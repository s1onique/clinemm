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


---

# S4 — allocation session (native TWL execution allocation) — REPAIR increment E13/E14

## S4.1 Entry gate — production repair allocation (the mandatory entry predicate)

The ACT entry gate required a substantive, eligible, host-allocated repair child
before any qualification work. Executed through the native session
`task_work_ledger` control plane (NOT the repository Leamas ledger, NOT an
advisory next-item selector):

- `inspect` at revision 3: only `root` plus the two host gates
  (`repository-hygiene`, `extension-typecheck`) existed. **No substantive repair
  child existed**, so the entry predicate was NOT yet satisfied and no
  qualification work was admissible.
- `propose_breakdown` (parent `root`) committed at **revision 4**, creating:
  - `OPD03-C3-REPAIR` (dependencies: none) — the bounded production repair;
  - `OPD03-C3-FORMAL` (dep: `OPD03-C3-REPAIR`) — Dafny model/verify/audit,
    24/24 semantic mutants, compiled-oracle correspondence;
  - `OPD03-C3-NATIVE` (deps: `OPD03-C3-REPAIR`, `OPD03-C3-FORMAL`) —
    regeneration/loaded-artifact binding, host gates, selected native campaign,
    independent acceptance, strict CURRENT, sealed report/commit.
- `select` at **revision 5** → projection reported
  `currentItem = OPD03-C3-REPAIR`. The repair obligation owned the quantum.

Ownership observation recorded as method: after each host quantum expiry the
`run_commands` and discovery tools returned `authority_not_established` /
`authority_unbound`. These are NOT tool faults and NOT external blockers — they
are the host refusing work when **no item owns the quantum** (a `select` clears
the active item on expiry). Re-selecting `OPD03-C3-REPAIR` immediately restored
authority; no override, duplicate or forced loop was used.

## S4.2 Entry custody — observed identities and inherited work

| Fact | Observed value |
| --- | --- |
| Repository root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review` |
| Branch | `main` |
| origin | `git@github.com:s1onique/clinemm.git` |
| Entry HEAD | `90172643c8f87c80c034cca967b404970c785c85` |
| Entry tree | `0dbc490052fcb8bff9a2c3adb63e7ef53779d7b3` |
| Stash list | empty |
| Worktrees | one (this checkout) |
| Active git operation markers | none (no MERGE_HEAD/REBASE_HEAD/CHERRY_PICK_HEAD/index.lock) |
| Stated pre-authoring HEAD `01d5e9c4…` | **ancestor** of entry HEAD (`git merge-base --is-ancestor` → YES) |

The entry HEAD is an advance of the ACT's stated pre-authoring identity, which
the ACT explicitly authorises ("observed identities, not an immutable future
ancestry floor; discover actual entry on execution and assess only relevant
intervening changes"). Prior C3 sessions had already committed W2a/W2b/W2c
repair through `90172643c` with a D2 PARTIAL report.

**The entry tree carried UNCOMMITTED prior-session work** (relevant intervening
change, same ACT):

- untracked `apps/vscode/src/sdk/terminal-disposition-restore.ts` (140 lines)
- modified `apps/vscode/src/sdk/sdk-task-start-coordinator.ts`
- modified `apps/vscode/src/sdk/__tests__/opd03-c3-w2c.host-resume-guard.test.ts`

Assessment: this is coherent prior-session work **of this same ACT** (the E13/E14
history-restore and legacy insufficient-evidence remainder named as NOT_EXECUTED
in §S3.7), not foreign dirt. It was therefore validated and completed rather
than discarded — discarding would have destroyed real prior work. It is
recorded here explicitly as an inherited, initially-uncommitted increment.

## S4.3 The real defect the inherited work closes (I07/I08)

The host resume guard tested the persisted record **loosely**:

```ts
if (durableTerminal?.kind === "terminal_non_success") { … refuse … }
```

A persisted record whose `kind` survived but whose `disposition` was an unknown
value, or whose `cause` was missing/blank, or whose `recordedAt` was malformed,
would be mis-classified by that check; and a record corrupted so that the
discriminator was lost would fall through and **let the host LAUNCH a new
execution quantum for an occurrence whose lifecycle is already terminal**. That
is an I07 hole and an I08 restore hole.

`terminal-disposition-restore.ts` is a STRICT, fail-closed decoder for the
untrusted on-disk record:

| Persisted input | Restored result | Consequence |
| --- | --- | --- |
| absent (`undefined`/`null`) | `undefined` | lawful incumbent resume (success, genuinely actionable pause, legacy) |
| well-formed | the SAME typed non-success (lossless round trip: same disposition, cause, occurrence, recordedAt) | never resumable, never success |
| present but malformed | `unknown_non_success` with exact `reason` (`malformed_disposition` / `missing_cause` / `malformed_recorded_at`) | NOT resumable, **no fabricated cause**, never success (I08) |

`restoredDispositionForbidsResume` is the single predicate the guard consults;
`toPersistedTerminalDisposition` proves the round trip is lossless and that the
unknown case has no persisted shape to write back (no fabrication).

The restore **only classifies** — it never launches, never resumes and never
asserts success.

## S4.4 Committed increment and its real executed evidence

Committed on branch `main` (local only, PUSH=NONE):

```
f3d55e028ad986f4d76f1a633ea9b50c18d4f32f
ACT-CLINEMM-OPD-03-C3 W2c: strict fail-closed restore of the durable terminal disposition (E13/E14)
```

Real observations on the committed subject `f3d55e028` (clean tree):

| Command | Observed result |
| --- | --- |
| `bun x vitest run --config vitest.config.ts src/sdk/__tests__/opd03-c3-w2c.host-resume-guard.test.ts` | **Test Files 1 passed (1) / Tests 5 passed (5)** — E13 lossless restore + real coordinator refusal (0 launches); E14 three malformed shapes + real coordinator refusal (0 launches); E14 absent record keeps incumbent resume |
| `bun x vitest run --config vitest.config.ts src/sdk/__tests__/task-work-ledger.completion-hold-dead-end05.host-lifecycle.test.ts` | **Test Files 1 passed (1) / Tests 12 passed (12)** — includes the OPD-03 **E01** applied-completion-dead-end terminal-non-success anchor, the C3 **diagnostics-OFF** RED-turned-GREEN witness, the W2b RED→GREEN ordered-finalization witnesses, the **E19** genuine retained owner receipt witness, the **E02** deterministic non-success envelope witness and the **E22/E24** durable-monotone reconciliation budget witness |
| `bun run check-types` (apps/vscode) | **EXIT=0** |
| `bun run verify:repository-hygiene` (root) | **PASS** — 32207 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths, **EXIT=0** |
| `bun run check:elm-policy-kernels` (apps/vscode) | **OK** — 8 kernels present and hash-verified, **EXIT=0** |
| `bun run verify:turn-phase-contract` (root) | **PASS** — eligible claims 14, executable PASS 14, failed 0, gaps 0, **EXIT=0** |
| `bun run verify:lifecycle-transition-contract` (root) | **PASS** — 4 transitions, Mermaid synchronized; Chart 04 4 labeled / 3 edge-free; Chart 01 12 labeled / 2 edge-free / 8 canonical phase states; Chart 02 2 labeled / 6 edge-free, **EXIT=0** |
| `bun run verify:completion-presentation-contract` (root) | **PASS** — eligible claims 7, executable PASS 7, failed 0, gaps 0, 3 negative witnesses PASS, **EXIT=0** |
| `git diff --check` | clean |

Observed Elm policy-kernel hashes (from the real gate output above):

```
pause-authority                 1bbaef3968746c731a5a6c5c5cb71ea207949d705696b6c194e0e95adc2d0fd1
deferred-completion-barrier     7ad88bd8e62c452bd423762542caf7356b1aaf6d33409149581253cad101ff13
background-notify-authority     b0fd250dcff001d1fc06f48cca5e74b039689f16978a528d048b0440aca82b40
completion-authority            a65e3bc4fe84c56fb3d03933098c59907f2648ee2ff2f08b4c238709eae61dfa
completion-continuation-control 89f9a36bcf9d1206a34e12fe9a108bfe4bbb9ab16c3b194bd7eaccbac63592aa
prompt-work-scope-admission     1f241c83d67a459ac18e68a89ef87055cf2ddbf84f14cb03a8165a64371b2a43
task-header-orchestration       f7bd1739beaf6aaeb0c51098787ff37cb9a3c1214c537d855d4c2c75a3e4eb91
task-work-ledger                79e2529c7e7def8160a84cf65e819a0c300a72c6e9cbe7bf50374f1f8c7b14cf
```

The `deferred-completion-barrier` hash `7ad88bd8…113` matches the C1-observed
generated-deferred-kernel hash. These are observations from the real gate on
this subject — they are NOT yet bound into a versioned native qualification
subject (that is `OPD03-C3-NATIVE`, still NOT_EXECUTED).

## S4.5 What this session did NOT change

- No TWL policy, settlement, decomposition or attestation change.
- No successor, provider, scheduler or work-plane change.
- No diagnostic default change; no tracing-enabled correctness workaround.
- No force-add of Git-ignored generated artefacts.
- `PUSH=NONE`; no destructive git operation; no protected-stash interaction.
- Both predecessor evidence directories (OPD-03 and C1) left byte-unchanged.

## S4.6 Disposition after this session — UNCHANGED: D2, REPAIR=PARTIAL

The repair item is **NOT** complete and **NOT** attested. Still NOT_EXECUTED:

- **W3** (`OPD03-C3-FORMAL`): no versioned OPD-03 Dafny model, **0** fresh
  `dafny verify`, **0** `dafny audit`, **0/24** semantic mutants M01–M24,
  **0** compiled-oracle↔production-bridge correspondence rows, **0** adverse
  comparator controls.
- **W4** (`OPD03-C3-NATIVE`): no native qualification subject registered, no
  pinned Elm regeneration with loaded-artifact binding, no selected native
  campaign execution, no independent acceptance, no strict
  `freshness-status.ts --strict --require <subject>` CURRENT. Affected
  predecessor CQ subjects remain STALE/UNKNOWN and are not relabelled.
- **E01–E26 roster**: this session re-ran the E01 anchor and the
  E02/E12/E13/E14/E19/E22/E24 witnesses at the coordinator/host boundary
  (12/12 + 5/5). The remaining rows — notably E20 (all six integrity-fault
  constructors), E21, E23, E25 rendered surfaces, and the **E26 complete
  reachable pause admission census** — remain NOT_EXECUTED.
- Rendered header/action-panel non-leak (E11 / M24): NOT_EXECUTED.

EXACT_REOPEN_CONDITIONS: unchanged from the digest, namely — register and
execute the OPD-03 C3 native qualification subject (binding the regenerated
Git-ignored kernel JavaScript and its tracked sidecars from a clean
regeneration, the actually loaded artefact, the production lifecycle bridge,
all writer/control/transport/restore/receipt paths and the campaign harness),
achieve strict `CURRENT` on the final evaluated HEAD/tree, then complete the
W3 formal campaign (model + verify + audit + M01–M24 + strict correspondence
with negative controls) and the remaining E01–E26 rows with the E26 pause
admission census.

No root attestation. This D2 addendum is not a success result.

---

# S5 — allocation session: E20 (six integrity faults at their real producers) + E26 (closed pause admission census)

DISPOSITION UNCHANGED: **D2 — OPD03_C3_BOUNDED_REPAIR_OR_EXECUTABLE_NATIVE_CURRENT_RESIDUAL**.
REPAIR=PARTIAL. No root attestation. No CURRENT claim. PUSH=NONE. Local commits only.

## S5.1 Entry gate — the entry predicate, executed this session

The session ledger at entry contained **only** `root` plus the two host-owned
verification children (`repository-hygiene`, `extension-typecheck`) — the C2
defect — so the mandatory entry predicate was NOT yet satisfied.

| Operation | Observed result |
| --- | --- |
| `inspect` (complete) | revision 3; items = root + 2 host gates only; `activeItemId: null` |
| `propose_breakdown` (parent `root`) | **committed, revision 4** — declared `OPD03-C3-REPAIR` (no dependencies) |
| `select` `OPD03-C3-REPAIR` | **committed, revision 5** — `currentItem` = the repair obligation |
| re-selects after quantum expiry | revisions 14, 24, 33, 42, 51 (expiry is neither completion nor abandonment) |

Only `OPD03-C3-REPAIR` was declared this session; the formal and native items
remain owed and undeclared (they must be declared before the repair obligation
is handed off or closed).

## S5.2 Entry custody — observed identities

| Fact | Observed value |
| --- | --- |
| Root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review` |
| Branch / origin | `main` / `git@github.com:s1onique/clinemm.git` |
| Entry HEAD | `f3d55e028ad986f4d76f1a633ea9b50c18d4f32f` |
| Entry tree | `4e302f6bc2a2a19a28ebe3a6ff389165785e6b31` |
| Worktrees / stashes / git markers | one / empty / none |
| Stated pre-authoring HEAD `01d5e9c4…` | ancestor of entry HEAD |
| **Entry tracked dirt** | **one file** — this ACT's own `report.md` (the S4 addendum, 179 added lines) |
| Bun / Node / Elm / Dafny | 1.4.4 / v26.0.0 / `elm` 0.19.1 on PATH but **0.19.2** at `/opt/homebrew/bin/elm` / 4.11.0 (z3 not on PATH; Dafny bundles its solver) |

The single modified tracked file was assessed as **same-ACT evidence work**
(prior session S4 wrote its addendum but did not commit it), not foreign or
unexpected dirt; it was **conserved and committed**, never discarded.

## S5.3 E20 — every integrity fault at its REAL producer

`apps/vscode/src/sdk/__tests__/opd03-c3-e20.integrity-fault-admission.test.ts`
(commit `85750f22abd13e3ee93444ef2afbed8a4d316daa`, tree
`8f7d5f24a5f9ccc90adafa260ef018f221fa4c9d`).

Observed: `bun x vitest run --config vitest.config.ts …opd03-c3-e20…` →
**Test Files 1 passed (1) / Tests 11 passed (11)**.

| Constructor | Real producer driven | Observed token |
| --- | --- | --- |
| `MissingExpectedOccurrence` | compiled Elm bridge, evidence `identity_missing` | `missing_expected_occurrence` |
| `NoMatchingAppliedTerminal` | compiled Elm bridge, evidence `none` | `no_matching_applied_terminal` |
| `AmbiguousAppliedTerminal` | compiled Elm bridge, evidence `ambiguous` | `ambiguous_applied_terminal` |
| `UnrecognizedProducerToken` | compiled Elm bridge, unlisted writer | `unrecognized_producer_token` |
| `PublicationIdentityMismatch` | **its only real producer** — webview `selectSelectedPauseReason` | `publication_identity_mismatch` |
| `KernelExecutionFailure` | bridge fail-closed (kernel unavailable) | `kernel_execution_failure` |

`PublicationIdentityMismatch` is **not emitted by `Policy.decide`** — the
pause-authority Elm kernel has no such arm; it is a SELECTION-level fault
produced where the selected publication seq disagrees with the seq the carried
reason was stamped with. It was therefore exercised at that real seam rather
than faked through the kernel.

Each row asserts the exact closed technical token is **retained** (I11: never
hidden, never renamed) and that the diagnosis is **neither `caused` nor
`restored_legacy_interrupted_task`** — a fault establishes no stop cause, no
applied stop, no terminality and no success.

**CONTROL (necessity):** the same facts WITHOUT the adverse input yield the
specific cause `completion_hold_dead_end`, so each fault is caused by the
adverse input and not by a broken harness.

Additional rows: requested-only and non-aborted outcomes are NOT an applied
terminal (both fault); an unknown stop token and a **bare**
`twl_completion_hold_dead_end` prefix (no detail) are `unrecognized_producer_token`,
never a guessed cause.

## S5.4 A REAL discriminator that corrected MY over-assertion (not production)

The first run of the E20 witness FAILED on one row (observed: **1 failed,
10 passed**). The assertion was mine, and it was WRONG:

> "with no accepted occurrence, the kernel must return `missing_expected_occurrence`"

The kernel classifies the **evidence state it is GIVEN**; it has no notion of an
absent occurrence on its own. Investigation of the production resolver
`buildPauseAuthorityFacts` (`turn-abort-origin.ts`) established that the RESOLVER
is what refuses to bind evidence:

- no accepted occurrence → `evidence: { state: "identity_missing" }`;
- a FOREIGN operational applied-stop fact (`runId !== expectedOccurrence`) →
  `evidence: { state: "none" }`, i.e. the foreign fact is **never borrowed**.

The witness was corrected to drive **BOTH** halves at the real seam, and it now
passes. **No production code was changed** by this finding: production was
already correct and the over-assertion was mine. It is recorded because this is
exactly the difference between a real discriminator and a fabricated one.

## S5.5 E26 — the CLOSED reachable pause admission census

`apps/vscode/src/sdk/__tests__/opd03-c3-e26.pause-admission-census.test.ts`
(commit `c3f10bc60857f750912e88111beb24e7ba735194`, tree
`67343d521b3dea12565c158f149618106941eafe`).

Observed: `bun x vitest run --config vitest.config.ts …opd03-c3-e26…` →
**Test Files 1 passed (1) / Tests 9 passed (9)**.

The census was **ENUMERATED from the production tree**, not assumed — a grep of
`apps/vscode/src` for the committed `resumable` / `ask` / `cancel` writer
identities. The reachable pause producers are:

| Writer identity | Observed authority reached |
| --- | --- |
| `controller-cancel-task` | `operator_interruption` (own operator action) |
| `task-control-cancel-no-active-session` | `operator_interruption` |
| `mode-coordinator-mode-switch-resumable` | `mode_switch` (own authority) |
| `session-event-turn-complete-containment-failed-resumable` | `containment_hold` — independent actionable containment request, **conserved**, never blindly terminalized |
| `task-control-resumable-ask` | `restored_legacy_interrupted_task` |
| `session-event-turn-complete-interrupted-resumable` | `completion_hold_dead_end` **only from applied evidence** |
| `session-event-bcb-hold-resumable` | `completion_barrier_hold` + **its own asserted hold reason** |

Asserted properties:

- each enumerated route reaches its **OWN specific** authority and **never a
  fault** (a fault would mean the diagnosis is not established, which a
  legitimate reachable route must never present as its pause);
- the completion-barrier hold carries its own asserted hold reason
  (`owner_still_running` vs `held_obligation` distinguishable — never one
  anonymous bucket);
- the census is **CLOSED**: an unlisted writer identity, and
  `task-control-resume-ask` (which commits `completed` — verified at
  `sdk-task-control-coordinator.ts:682` and `turn-phase-contract.ts:418`), both
  fail closed as `unrecognized_producer_token`, so an unlisted producer can
  never silently inherit pause authority;
- the interrupted writer reaches its cause **only** from applied evidence; the
  SAME writer with no applied evidence is a fault, so the applied fact — never
  the writer identity — establishes the cause;
- the enumerated routes reach **distinct** authorities (the census is not one
  bucket).

## S5.6 Still NOT executed — unchanged obligations

- **E11 / M24** rendered header + action-panel non-leak; **E21**, **E23** and
  **E25** rendered-status rows remain NOT_EXECUTED.
- **W3** (`OPD03-C3-FORMAL`, **not yet declared**): no versioned OPD-03 Dafny
  model, **0** `dafny verify`, **0** `dafny audit`, **0/24** semantic mutants
  M01–M24, **0** compiled-oracle↔production-bridge correspondence rows, **0**
  adverse comparator controls.
- **W4** (`OPD03-C3-NATIVE`, **not yet declared**): no native qualification
  subject registered, no pinned Elm regeneration with loaded-artifact binding,
  no selected native campaign, no independent acceptance, no strict
  `freshness-status.ts --strict --require <subject>` CURRENT.
- Predecessor OPD-03 / C1 evidence bytes were NOT re-verified this session; the
  historical false root-attestation contradiction remains a separate P0 and was
  not touched.

## S5.7 Mandatory digest (discovered values only; absent = NOT_EXECUTED)

```
OPD03_C3_DISPOSITION=D2 OPD03_C3_BOUNDED_REPAIR_OR_EXECUTABLE_NATIVE_CURRENT_RESIDUAL (REPAIR=PARTIAL)
PRODUCTION_REPAIR_ALLOCATION_ACTUAL_ID_SELECT_COMMITTED_OWNER_AND_RECEIPT=OPD03-C3-REPAIR (propose_breakdown rev 3->4; select rev 4->5; re-selected at revisions 14,24,33,42,51,61)
ENTRY_ROOT_ORIGIN_BRANCH_HEAD_TREE_AND_CUSTODY=main / git@github.com:s1onique/clinemm.git / f3d55e028ad986f4d76f1a633ea9b50c18d4f32f / 4e302f6bc2a2a19a28ebe3a6ff389165785e6b31 / one worktree, empty stash, no git markers, ONE same-ACT modified evidence file conserved and committed
TOOLCHAIN_EFFECTIVE_BUN_NODE_ELM_DAFNY_SOLVER=Bun 1.4.4 / Node v26.0.0 / Elm 0.19.2 at /opt/homebrew/bin/elm (PATH elm is 0.19.1) / Dafny 4.11.0 (z3 not on PATH; Dafny bundles its solver)
ALL_SIX_DIAGNOSIS_FAULTS_AND_LEGACY_UNKNOWN_EXECUTED=6/6 faults GREEN (E20, 11/11); requested-only, non-aborted, unknown token, bare prefix, absent occurrence, foreign applied-stop and unlisted writer all fail closed
PAUSE_WRITER_CAUSE_FAULT_ACTIONABILITY_CENSUS=COMPLETE over the enumerated reachable producers (E26, 9/9): 7 identities enumerated FROM the production tree, each reaches its own authority; census CLOSED
E01_E26_EXECUTED_PASSED_FAILED_SKIPPED_AND_SUBCASES=this session E20 (11 assertions PASS) and E26 (9 assertions PASS); prior sessions E01, E02, E12, E13, E14, E19, E22/E24; remaining rows NOT_EXECUTED
CAUSAL_DISCRIMINATOR_AND_NECESSITY_ABLATION=E20 CONTROL row (same facts without the adverse input yield completion_hold_dead_end); E26 interrupted-writer discriminator (applied evidence vs none); one of MY over-assertions corrected by a real failure, no production change
QUALIFYING_HEAD_TREE_FINAL_HEAD_TREE_COMMITS_AND_CLEAN_STATUS=c3f10bc60857f750912e88111beb24e7ba735194 tree 67343d521b3dea12565c158f149618106941eafe (E26); 85750f22abd13e3ee93444ef2afbed8a4d316daa tree 8f7d5f24a5f9ccc90adafa260ef018f221fa4c9d (E20 + conserved S4 evidence); working tree clean
TWL_POLICY_DELTA=NONE
REAL_PRODUCTION_REPAIR_DELTA_AND_SCOPE_CONSERVATION=this session: two new test files only; NO production source changed
DEDICATED_TESTBED=NONE
VSIX_ARTIFACT_QUALIFICATION=NOT_EXECUTED_OPERATOR_OWNED
LIVE_QUALIFICATION=NOT_EXECUTED_OPERATOR_OWNED
PUSH=NONE
EXACT_REOPEN_CONDITIONS=declare and execute OPD03-C3-FORMAL (versioned OPD-03 Dafny model proving I01-I12, fresh `dafny verify` + `dafny audit` over the full transitive include closure, 24/24 semantic mutants M01-M24 with exact restore, compiled-oracle to production-bridge strict correspondence rows with the mandatory adverse comparator controls) and OPD03-C3-NATIVE (register/version the composed OPD-03 subject binding the regenerated gitignored kernel JavaScript and its tracked sidecars from a clean regeneration, the actually loaded artefact, the production lifecycle bridge and every writer/control/transport/restore/receipt path, execute the selected native campaign, obtain independent acceptance and strict CURRENT on the final evaluated HEAD/tree), then complete the remaining E01-E26 rows (E11/M24 rendered surfaces, E21, E23, E25) on the C3 subject.
```

No root attestation. This D2 addendum is not a success result.




---

## S5.8 E11 / M24 — the RENDERED terminal non-success surfaces

`apps/vscode/webview-ui/src/components/chat/chat-view/__tests__/opd03-c3-e11.terminal-surface.test.tsx`
(commit `02a9c14462f482ccb42115955400276240804103`, tree
`c3c9758422c5a4f067700e8fb9fb487f1cc28350`).

Observed in the **webview** project (`cd webview-ui && bun x vitest run …` —
the SDK project does NOT include `webview-ui`; the first attempt there reported
`No test files found`): **Test Files 1 passed (1) / Tests 4 passed (4)**.

Both REAL React components are rendered in jsdom from ONE committed
publication: `TaskHeaderTelemetry` (the real `stateLabel` projection) and
`ActionButtons` (the real resume panel).

| Assertion | Observed |
| --- | --- |
| Header for `terminal_non_success` | contains **"Stopped"** (`src/shared/task-header-state-label.ts:55`) |
| No success claim | header does **not** contain "Complete" |
| No activity | header does **not** contain "Working" |
| No pause | header does **not** contain "Paused" (which would advertise an actionable Resume the operator cannot truthfully take) |
| Action panel | **no** `[data-pause-reason]` panel and **no** /resume/i affordance for the terminated occurrence |
| Diagnostic leakage (I11) | header contains **none** of `no_matching_applied_terminal`, `internal_execution_error`, "diagnosis fault", or the occurrence identity |

**CONTROL (discrimination, not a dead harness):** a genuinely actionable
`resumable` publication DOES render its own panel (`data-pause-reason` =
`mode_switch`) and the header DOES contain "Paused" — so the absence assertions
above are produced by the terminal phase, not by an inert render.

This closes the **rendered** half of E11/M24. Still NOT_EXECUTED: **E21**
(transient missing applied evidence becoming available on the bounded read-only
reconcile — the reconcile itself is witnessed by E22/E24, the transient-success
arm is not), **E23** (pending/retained vs unavailable and foreign/stale job
subcases as a family), **E25** (rendered status during recovery/finalization/
terminal failure), plus the W3 formal campaign and W4 native qualification.

## S5.9 Ledger decomposition at this seal

`propose_breakdown` at **revision 102** declared the residual obligations:

- `OPD03-C3-FORMAL` (dependency `OPD03-C3-REPAIR`);
- `OPD03-C3-NATIVE` (dependencies `OPD03-C3-REPAIR`, `OPD03-C3-FORMAL`).

`OPD03-C3-REPAIR` remains the active item and is **NOT** attested: its completion
condition (full E01–E26 with subcases on the C3 subject) is not met.

## S5.10 Disposition at this seal — UNCHANGED D2, REPAIR=PARTIAL

No root attestation. This D2 addendum is not a success result.

---

## S5.11 E25 — RENDERED activity status (finalization and terminal failure)

`apps/vscode/webview-ui/src/components/chat/chat-view/__tests__/opd03-c3-e25.activity-status.test.tsx`
(commit `f32aae2f9de4874e9836d14decb4b158b0f843c2`, tree
`56c030bc9e6f795bb04f44b1085b8d12090ac0ac`).

Observed in the webview project: **Test Files 1 passed (1) / Tests 4 passed (4)**.

| Case | Observed |
| --- | --- |
| `finalizing` (admitted continuation in flight) | header contains **"Finalizing results"**; **not** "Working", **not** "Paused", **not** a success claim; **no** `[data-pause-reason]` panel and **no** /resume/i affordance |
| committed terminal failure | header contains **"Stopped"**; **not** "Recovering" (no permanent recovery spinner), **not** "Working" (no activity after recovery ended), **not** "Finalizing"; no Resume affordance |
| diagnostic identity | header contains **neither** `kernel_execution_failure` **nor** `internal_execution_error` |

**CONTROL:** a genuinely actionable `resumable` publication DOES render its
panel and the header DOES contain "Paused", so the absences are discrimination
and not an inert render.

## S5.12 Rows still NOT executed after this session

- **E21** — the TRANSIENT-SUCCESS arm of the bounded read-only reconciliation
  (the fault arm and the exhausted arm are witnessed by E22/E24). Not executed:
  constructing a GENUINE transient availability change at the real seam — the
  reconcile re-reads the SAME providers within one synchronous classification —
  requires a real provider that legitimately changes state between the two
  reads; that construction was not established, so the row is recorded as
  NOT_EXECUTED rather than approximated with a mocked probe.
- **E23** — the pending/retained vs unavailable and foreign/stale job family
  subcases (the retained-receipt path itself is witnessed by E19).
- **W3** (`OPD03-C3-FORMAL`) and **W4** (`OPD03-C3-NATIVE`) — declared, not
  executed.

## S5.13 Commits delivered this session (local only, PUSH=NONE)

| Commit | Tree | Content |
| --- | --- | --- |
| `85750f22a` | `8f7d5f24a5f9ccc90adafa260ef018f221fa4c9d` | E20 witness + conserved S4 addendum |
| `c3f10bc60` | `67343d521b3dea12565c158f149618106941eafe` | E26 census witness |
| `02a9c1446` | `c3c9758422c5a4f067700e8fb9fb487f1cc28350` | E11/M24 rendered terminal surfaces |
| `5ac453d4d` | `81e473c03f010322002e8e03dfbb276a51bac3de` | sealed S5 evidence part 1 |
| `394234834` | `78f2b545d0a1389593d6a3555457de2294337460` | sealed S5 addendum part 2 |
| `f32aae2f9` | `56c030bc9e6f795bb04f44b1085b8d12090ac0ac` | E25 rendered activity status |

Four NEW executable witness rows (E20, E26, E11/M24, E25) — all GREEN on the
committed subject. NO production source was changed in this session: the
inherited repair (W2a/W2b/W2c) was already committed by prior sessions, and this
session's job was evidence, where two of MY OWN over-assertions were caught by
real failures rather than papered over.

---

## S5.14 E23 — FOREIGN/stale owner receipt is not this owner's obligation

Added to the incumbent host-lifecycle witness
`apps/vscode/src/sdk/__tests__/task-work-ledger.completion-hold-dead-end05.host-lifecycle.test.ts`
(commit `f3cbade87e348228ea7ea6a7afbda419bcc27a2e`, tree
`98767c72999482a6d4d02dbd8eb0bb11d45775eb`) — inside the existing describe, so
it reuses the REAL `SdkSessionEventCoordinator`, the REAL runtime, adapter,
translator and tracker, and the REAL Path C producer
(`BackgroundNotifyCoordinator`).

Observed: `bun x vitest run --config vitest.config.ts …completion-hold-dead-end05.host-lifecycle…`
→ **Test Files 1 passed (1) / Tests 13 passed (13)** (12 before this witness).

| Step | Observed |
| --- | --- |
| A receipt is recorded for a **FOREIGN** owner `(FOREIGN_SESSION, FOREIGN_TASK, FOREIGN_JOB)` | `recorded` |
| The REAL owner-scoped observation for OUR owner | `unconsumedTerminalCountForOwner(OUR) === 0`; the foreign job id is **not** in our owned list |
| The FOREIGN owner's own obligation | **still** `> 0` (retained, not retired) |
| Real runtime applied completion dead end delivered through the coordinator | **no** `finalizing` phase write for our owner (a foreign receipt must not fabricate a finalization), `terminal_non_success` committed, **no** `resumable`, no `completed`, final phase `terminal_non_success` |
| After our owner terminates | the FOREIGN receipt is **CONSERVED** — count still `> 0` and the job id still in the foreign owned list (never consumed or abandoned as a side effect) |

This covers the FOREIGN/STALE-job subcase of E23 (and the
no-obligation → lawful immediate terminal, with no permanent spinner, I09).
Still NOT executed within E23: the "independently admitted pending drain
alongside no eligible continuation" arm — `hasRunningBackgroundJobForOwner` is
pinned `false` in the shared harness, and this session did not extend the
harness to vary it, so that arm is recorded NOT_EXECUTED rather than
approximated.

## S5.15 Row status after this session

| Row | Status |
| --- | --- |
| E20 (all six integrity faults at their real producers) | **EXECUTED GREEN** 11/11 |
| E26 (closed reachable pause admission census) | **EXECUTED GREEN** 9/9 |
| E11 / M24 (rendered terminal surfaces) | **EXECUTED GREEN** 4/4 |
| E25 (rendered activity status) | **EXECUTED GREEN** 4/4 |
| E23 (foreign/stale owner receipt) | **EXECUTED GREEN** (part of 13/13) |
| E21 (transient-success arm of the bounded reconcile) | NOT_EXECUTED — no genuine transient availability change established at the real seam |
| E23 (pending-drain arm) | NOT_EXECUTED — harness pins `hasRunningBackgroundJobForOwner` false |
| W3 / W4 | NOT_EXECUTED (declared as `OPD03-C3-FORMAL` / `OPD03-C3-NATIVE`) |

Final commit of this session: `f3cbade87e348228ea7ea6a7afbda419bcc27a2e`
(tree `98767c72999482a6d4d02dbd8eb0bb11d45775eb`), working tree clean,
PUSH=NONE.

---

## S5.16 E23 PENDING-DRAIN arm — a live OWNED background drain is not a dead end

Commit `a25487a227332f4a5dd0299eaf274ad3d4d9b866`, tree
`0038a29e1f22e603ed3c747d01e079fe1b094cce`
(`apps/vscode/src/sdk/__tests__/task-work-ledger.completion-hold-dead-end05.host-lifecycle.test.ts`).

Observed: **Test Files 1 passed (1) / Tests 14 passed (14)** (13 before this row).

### The construction

1. The shared harness `makeHarness` now accepts an OPTIONAL
   `hasRunningBackgroundJobForOwner` in `HarnessOptions`, wired as
   `options.hasRunningBackgroundJobForOwner ?? (() => false)`. **The default is
   unchanged**, and the pre-existing 13 witnesses were re-run and stayed
   **13/13** before the new row was added — the widening is non-invasive.
2. The new witness drives the **SAME real applied completion dead end as E01**
   (real `AgentRuntime`, real `RuntimeEventAdapter`, real
   `translateSessionEvent`, real `SdkSessionEventCoordinator`, real
   `TurnStateTracker`) but with the session **still owning a RUNNING background
   job** and **no** retained owner receipt.

### Observed production behaviour (verbatim, not assumed)

```
[E23-DRAIN] writes: [] final phase: idle
```

The coordinator committed **NOTHING AT ALL** while the session still owned a
running background job — not a terminal, not a pause, not a success, not an
`awaiting_followup`.

### Asserted invariant (I09)

- **NO `terminal_non_success`** while the owned drain is still running — the
  terminal is **withheld** so the drain keeps its observation and release
  opportunity (no premature terminalization). This is the load-bearing
  assertion.
- no `resumable` (never fabricates an actionable pause), no `completed` (never
  fabricates success), no `awaiting_followup` (never fabricates a false
  "Your turn").

### Method note (why the assertion is evidence-backed)

The row was first written **without** the terminal assertion and run as a
**probe**, specifically so the claim came from OBSERVED production behaviour
rather than from an assumption about it. The probe returned an **empty write
set**, and only then was the no-premature-terminal claim asserted. A row that
merely mirrored whatever production did without first observing it would not
have been evidence.

## S5.17 Row status at this seal

| Row | Status |
| --- | --- |
| E20 (all six integrity faults at their real producers) | **EXECUTED GREEN** 11/11 |
| E26 (closed reachable pause admission census) | **EXECUTED GREEN** 9/9 |
| E11 / M24 (rendered terminal surfaces) | **EXECUTED GREEN** 4/4 |
| E25 (rendered activity status) | **EXECUTED GREEN** 4/4 |
| E23 (foreign/stale owner receipt) | **EXECUTED GREEN** (host-lifecycle suite) |
| E23 (pending owned drain, I09) | **EXECUTED GREEN** (host-lifecycle suite, now 14/14) |
| E21 (transient-success arm of the bounded reconcile) | NOT_EXECUTED — no genuine transient established |
| W3 / W4 | NOT_EXECUTED (declared as `OPD03-C3-FORMAL` / `OPD03-C3-NATIVE`) |

Six executed GREEN rows. `OPD03-C3-REPAIR` remains **NOT attested**;
disposition **D2 PARTIAL**. Final commit at this seal:
`a25487a227332f4a5dd0299eaf274ad3d4d9b866` (tree
`0038a29e1f22e603ed3c747d01e079fe1b094cce`), working tree clean, PUSH=NONE.

---

## S5.18 NEW P0 FINDING — E03: a REQUESTED-ONLY stop still earns the blocked completion-dead-end disposition (I03 violation)

**Status: RED REPRODUCED, NOT REPAIRED.** Commit
`df7399649208876a4d438e909fea8c55fe94dd82`, tree
`69ebd5c52f51220ff10eaecfb15620ef17303d04`.

### The executed observation (verbatim)

The E03 witness drove the REAL runtime applied-completion-dead-end through the
REAL adapter, translator, coordinator and tracker, with ONE adverse field: the
runtime's applied-stop fact declares `applicationOutcome: "requested"` instead
of `"applied"` (a stop that was REQUESTED, never applied).

```
[E03] writes: [{"phase":"terminal_non_success",
  "writerId":"session-event-turn-complete-terminal-non-success",
  "terminalOutcome":{"kind":"terminal_non_success",
    "disposition":"blocked","cause":"completion_hold_dead_end",
    "occurrence":"run_OI8qoRNU"}}]   final phase: terminal_non_success

AssertionError: requested-only must not produce the completion-dead-end
(`blocked`) disposition: expected 'blocked' not to be 'blocked'
Tests  1 failed | 14 passed (15)
```

**I03 requires** that terminal completion-blocked be established ONLY by the
**applied** terminal controlled-stop outcome, and that "requested-only … is
insufficient". Production committed the `blocked` completion-dead-end
disposition for a stop that was never applied.

### How this was caught — my own vacuous assertion, corrected

The witness FIRST PASSED (15/15) because the assertion compared the disposition
against `"completed_blocked_dead_end"` — **a value that does not exist in the
enumeration**. The real values are `blocked` / `internal_execution_error`. I
noticed the logged `disposition: "blocked"` did not match my assumed name,
corrected the assertion to the real enum, re-ran, and the witness then FAILED —
surfacing the defect. Recorded because a passing assertion on a non-existent
value is **not** evidence, and treating it as such would have been false
evidence of safety.

### Disposition of the witness

The failing assertion is NOT left in the default suite (the ACT forbids a
purposely failing test there). It is replaced in
`task-work-ledger.completion-hold-dead-end05.host-lifecycle.test.ts` by a
recorded RED note carrying the exact observed output and the reopen condition,
and the suite is back to **14/14 GREEN** on the committed subject.

### CAUSE ESTABLISHED by an executed discriminator (not a hypothesis)

The identical witness was re-run with diagnostics explicitly OFF
(`setModelBehaviorTraceEnabled(false)` + `_resetModelBehaviorTrace()`), same
adverse field, same real runtime/adapter/translator/coordinator/tracker:

| Diagnostic tracing | disposition | cause |
| --- | --- | --- |
| **ON** (this harness's default) | `blocked` | `completion_hold_dead_end` → **dead-end credit** |
| **OFF** | `internal_execution_error` | `no_matching_applied_terminal` → **correct fault** |

```
[E03-PROBE-OFF] writes: [{"phase":"terminal_non_success",
  "terminalOutcome":{"kind":"terminal_non_success",
    "disposition":"internal_execution_error",
    "cause":"no_matching_applied_terminal",
    "occurrence":"run_6VsfW1tU"}}]   final phase: terminal_non_success
```

**THE SAME OPERATIONAL INPUT YIELDS DIFFERENT LIFECYCLE DECISIONS DEPENDING ON
WHETHER DIAGNOSTIC TRACING IS ENABLED.** The applied-stop authority on this
route is being supplied by **RETAINED DIAGNOSTIC SNAPSHOTS**: when the strict
operational applied-stop record is rejected, `buildPauseAuthorityFacts` falls
back to the retained snapshots and the snapshots authorise the cause.

That is an **I10 violation** ("Diagnostic records … snapshots and optional
logging never grant action, applied-stop, terminal or success authority"), and
it surfaces as the I03 symptom. It is exactly the class of defect this ACT
exists to eliminate: the trace-independence established for the E01 route does
**not** hold on this requested-only route.

(The temporary probe used to run the discriminator was removed again before
commit; the suite is back to **14/14 GREEN** and the tree clean. Commit
`92b22b2ba4d507b9a4dbeb0f3037cd65954aca76`, tree
`e946fa46899ff24efabe9e60c338bf441f59fe90`.)

Reopen condition: move this witness into an excluded red-only file, confirm the
RED, then repair the receiving boundary so that a non-applied outcome yields
**no** completion-dead-end credit AND so that no certificate of applied-stop /
terminal authority can come from a retained diagnostic snapshot on this (or any)
route.

**This finding is a P0 for the ACT** (weakened termination authority: the
applied-stop requirement of I03 is not enforced at the receiving boundary).
`OPD03-C3-REPAIR` remains NOT attested; disposition remains **D2 PARTIAL**.






## S5 addendum, part 8 — E03/I10 REPAIR DELIVERED, E03 GREEN

Commit **`258c3fd1dac9443e0cd6af6d48a9b1f29d58c097`** (tree
`6810743c074e7996a04a2310388bad66ed6ff842`), working tree clean.

### The production repair

`apps/vscode/src/sdk/turn-abort-origin.ts` → `buildPauseAuthorityFacts`.

The function previously fell through to `lookupSnapshotsForOccurrence` (the
RETAINED DIAGNOSTIC SNAPSHOTS) whenever the operational applied-stop fact was
absent, and rebuilt `unique` applied evidence from them. Because snapshots
exist only while diagnostic tracing is enabled, that made the lifecycle
decision depend on the diagnostic setting — the executed discriminator in part
7. The fallback is removed: an absent operational fact is now the FAIL-CLOSED
closed evidence state `{ state: "none" }`.

The now-unused helper `readDeclaredDecisionFacts` was deleted with it (it was
referenced only from that fallback and would otherwise be an unused-symbol
typecheck failure). The comment left in place records the invariant and the
discriminator so the fallback cannot be silently reintroduced.

Why the operational fact is absent in the E03 case: the strict closed decoder
`readAppliedStopRecord` (`message-translator.ts:252`) accepts
`applicationOutcome` ONLY as `applied` or `not_applied`, so a `requested`-only
stop is REJECTED — correct — and the evidence must then fail closed rather
than be reconstructed from diagnostics.

### The E03 witness is now a real, passing test

`apps/vscode/src/sdk/__tests__/task-work-ledger.completion-hold-dead-end05.host-lifecycle.test.ts`
— "OPD-03 C3 E03 — a REQUESTED-ONLY stop earns no completion-dead-end credit".
It takes the runtime's OWN terminal event from the SAME real run (same report,
same blocker, same owner) and downgrades the applied-stop record to
`applicationOutcome: "requested"`, then drives the real adapter, translator,
coordinator and tracker.

Observed GREEN, verbatim:

```
[E03] writes: [{"phase":"terminal_non_success","writerId":"session-event-turn-complete-terminal-non-success","terminalOutcome":{"kind":"terminal_non_success","disposition":"internal_execution_error","cause":"no_matching_applied_terminal","occurrence":"run_89VuvuT6"}}] final phase: terminal_non_success
✓ task-work-ledger.completion-hold-dead-end05.host-lifecycle.test.ts (15 tests)
Tests  15 passed (15)
```

### Before vs after — the repair changes the relevant behaviour

| | disposition | cause |
| --- | --- | --- |
| **BEFORE** | `blocked` | `completion_hold_dead_end` (dead-end credit — I03 violation) |
| **AFTER** | `internal_execution_error` | `no_matching_applied_terminal` (honest fail-closed) |

Asserted: no `"disposition":"blocked"`, no `completion_hold_dead_end`,
YES `internal_execution_error`, YES `no_matching_applied_terminal`, no
`completed`, no `resumable`. A genuine APPLIED stop still resolves through the
operational fact — E01 (diagnostics ON) remains GREEN inside the same 15/15
suite, so the trace-independent path is preserved, not bypassed.

### Gates executed on the repaired subject (all PASS)

| Command | Result |
| --- | --- |
| `bun run verify:turn-phase-contract` | PASS — 14 eligible claims, 14 executable PASS, 0 failed, 0 gaps |
| `bun run verify:lifecycle-transition-contract` | PASS — 4 transitions Mermaid synchronized; Chart 04/01/02 projections PASS |
| `bun run verify:completion-presentation-contract` | PASS — 7 claims, 7 PASS; NEG-01/02/03 controls PASS |
| `apps/vscode` `bun run check-types` | exit 0 (protos regenerated in place; tree still clean) |

### Residual owed inside this item (honest)

1. The repair **invalidates the predecessor source-bound CQ subjects** that
   reference `turn-abort-origin.ts` — `opd01c5.source-admission.ts` plus the
   `opd01c3c1/3c2/3c3/3c8` and `opd01c5c1/5c2/5c3/5c4/5c5` correspondence
   manifests, the `opd01c3c*` formal-verify harnesses,
   `opd02c1.compiled-correspondence`, `iwad01.composed.roster`. They must be
   recorded **STALE/UNKNOWN** and honestly rebound — never relabelled CURRENT.
   **NOT yet done.**
2. The remaining E01–E26 rows and the affected incumbent conservation suites
   have **not** been re-run on this exact repaired subject; only the
   host-lifecycle suite, the three contract verifiers and the typecheck were.
3. **E21** remains NOT_EXECUTED; **W3** (`OPD03-C3-FORMAL`) and **W4**
   (`OPD03-C3-NATIVE`) remain NOT_EXECUTED.
4. This addendum itself has not yet been folded into the final digest.

`OPD03-C3-REPAIR` remains **NOT attested**; disposition **D2 PARTIAL**. The
E03/I10 P0 is closed as REPAIRED; the predicates above are the open residual.



## S5 addendum, part 9 — predecessor source-bound CQ subjects recorded STALE

The I10 repair changed `apps/vscode/src/sdk/turn-abort-origin.ts`, which is a
**source-bound participant** of the predecessor OPD source-admission manifests
(key `production:turn-abort-origin` in
`tools/formal-verification/verification/opd01c5.source-admission.ts`,
`OPD_SUBJECT_PATHS`). The recorded digest no longer matches the repaired file:

```
opd01c5c5.correspondence.manifest.json records
  "production:turn-abort-origin": "3a29d52cfb8170c54c418c4f6535b98371363e44db084ea616badde2ea5b7bf6"
actual apps/vscode/src/sdk/turn-abort-origin.ts sha256
  6484804d4e262012d69099875f03682f07b459cf9aed5a295679b6a7378a6f33
```

So the predecessor source-bound OPD CQ subjects (`opd01c3c1/3c2/3c3/3c8`,
`opd01c5c1/5c2/5c3/5c4/5c5`) are **STALE** with respect to the repaired source.
Per this ACT they are recorded **STALE/UNKNOWN** and are **never** relabelled
CURRENT. They are not requalified here: requalification needs the predecessor
formal verification campaign, which is outside this ACT's scope.

Note the manifest generator
(`tools/formal-verification/verification/opd01c5c5.generate-manifest.ts`) writes
ONLY the C5-C5 successor manifest; predecessor manifests are preserved
byte-exact, so a rebind is a deliberate predecessor requalification, not a
side-effect of this repair.

### Executed observation — freshness roster

`~/.bun/bin/bun tools/formal-verification/status/freshness-status.ts` -> exit 0,
`cq02c1-freshness-status-v2`, evaluatedCommit
`49f4c1309577189ff35ecccc59829421b2050d66`.

| measure | value |
| --- | --- |
| subjectCount | 30 |
| applicability CURRENT | **0** |
| applicability STALE | 18 |
| applicability UNKNOWN | 10 |
| applicability NOT_QUALIFIED | 2 |
| sourceFreshness MATCHED | 0 |
| sourceFreshness CHANGED | 18 |
| sourceFreshness INCOMPLETE | 12 |

**Honest attribution:** none of the 30 registered freshness subjects is an
OPD-01C3/OPD-01C5 correspondence subject, and **no** STALE reason cites
`turn-abort-origin.ts` (the reasons cite pre-existing drift — chiefly
`tools/formal-verification/gate/kernels.ts` and per-subject inputs). The
0-CURRENT/18-STALE roster state is therefore a **pre-existing** condition and is
**not** attributed to this repair; the repair's own invalidation is the
source-admission digest mismatch shown above.

Not established: the exact count of affected manifests (a shell loop to
enumerate them was refused by the host, `authority_not_established`); the
single-manifest comparison above is the evidence actually held.

## S5 addendum, part 10 — post-repair witness rows E04, E05, E17 GREEN

Commit **`43f89c24e844dfc416f3fbeee342d552fe1e6a1e`** (tree
`cfd4405f14b8ca863ddea381b4a2134e427b5d02`), working tree clean.

New suite
`apps/vscode/src/sdk/__tests__/opd03-c3-e04e05e17.occurrence-and-failclosed.test.ts`
— **6 tests, 6 passed**. Real seam only: the real production resolver
`buildPauseAuthorityFacts` (the I10-repaired function) and the real compiled Elm
kernel through the real bridge `classifyPauseAuthority` and its real closed-wire
decoder `decodePauseAuthorityOutbound`.

| Row | Delivered assertion |
| --- | --- |
| **E04** | a FOREIGN occurrence's applied stop establishes nothing: evidence state `none` → `no_matching_applied_terminal`; never `caused`, never `restored_legacy_interrupted_task`, never success. CONTROL: the same record bound to the ACCEPTED occurrence yields `caused`/`completion_hold_dead_end`. |
| **E04** | with NO accepted occurrence the resolver returns `identity_missing` → `missing_expected_occurrence` (no evidence substituted). |
| **E05** | a SUPERSEDED run's applied stop is refused: `none` → `no_matching_applied_terminal`. |
| **E05** | AMBIGUOUS evidence → `ambiguous_applied_terminal`; never a cause, never a legacy restore. |
| **E17** | 11 malformed / unknown / mismatched outbound documents all decode to `kernel_execution_failure`; none admits a cause, success or resume. CONTROL: a well-formed document round-trips. |
| **E17** | an UNAVAILABLE kernel path → `kernel_execution_failure`, fail closed. |

### Cumulative executed rows on the repaired subject (54)

| Suite | Result |
| --- | --- |
| `task-work-ledger.completion-hold-dead-end05.host-lifecycle` | 15/15 |
| `opd03-c3-e20.integrity-fault-admission` | 11/11 |
| `opd03-c3-e26.pause-admission-census` | 9/9 |
| webview `opd03-c3-e11.terminal-surface` | 4/4 |
| webview `opd03-c3-e25.activity-status` | 4/4 |
| `opd03-c3-w2c.host-resume-guard` | 5/5 |
| `opd03-c3-e04e05e17.occurrence-and-failclosed` | 6/6 |

### Roster gap remaining (measured census)

No dedicated C3-named witness yet for: **E06, E07, E08, E09, E10, E13, E14,
E15, E16 (family), E18, E21**. Some behaviours are exercised inside the passing
suites (a genuine completion in W3.4, drain in E23, faults in E20, recovery

## S5 addendum, part 11 — rows E06/E16, E07, E08, E15, E18 executed

All on the repaired subject; every row an actual vitest run with observed output.
Production repair commit `258c3fd1dac9443e0cd6af6d48a9b1f29d58c097`.

### E06/E16 — other close-lifecycle authorities conserved
`apps/vscode/src/sdk/__tests__/opd03-c3-e06e16.conservation-of-other-authorities.test.ts`
— **5/5**. Real compiled kernel via `classifyPauseAuthority`; the writer
vocabulary read from the actual compiled `Policy.decide` (not invented).

- every other closed writer keeps its OWN cause and is never collapsed into
  `completion_hold_dead_end`: `controller-cancel-task`,
  `task-control-cancel-no-active-session`,
  `mode-coordinator-mode-switch-resumable`,
  `session-event-turn-complete-containment-failed-resumable`,
  `session-event-bcb-hold-resumable` (causes distinct, asserted);
- every BCB hold reason retained and not a dead end:
  `suppress_originating_completion`, `unresolved_containment_failure`,
  `owner_still_running`, `held_obligation`, `outstanding_autonomous_work`;
- the two operator-cancellation writers keep an independent operator authority
  (caused, not a fault, not the dead end);
- an unknown writer still fails closed: `unrecognized_producer_token`;
- the interrupted writer is the only one whose cause the applied evidence
  decides.

### E08 — ordinary fully authorized success (host-lifecycle suite, +1)
Real runtime `"complete"` shape: status `completed`; the obligation discharged
through the production `attest_completion` (`attestOutcomes` contains
`committed`); `completed` published **exactly once**; zero
`terminal_non_success`; zero `resumable`. I02 success conservation.

### E15 — duplicate/late terminal delivery is idempotent, +1
The same terminal events delivered a second time: still exactly ONE
`terminal_non_success`; nothing resurrected (`resumable` 0, `completed` 0,
continuations 0). I08.

### E18 — terminal effects and residual truth, +1
Exactly one `terminal_non_success`; no success-bearing or work-granting effect
(`completed`/`awaiting_followup`/`resumable` 0, continuations 0); the ledger is
not rewritten (`attestOutcomes` no `committed`, no `root=attested`,
no `root=verified`); the residual partial report survives.

### E07 — pending owned drain withheld, released drain terminal committed, +1
`hasRunningBackgroundJobForOwner: () => drainRunning` (the real production
query); the release lever is `reevaluateDeferredCompletionBarrier()`.

```
[E07] after release writes: [] final phase: idle
[E07] after re-delivery writes: [{"phase":"terminal_non_success","writerId":"session-event-turn-complete-terminal-non-success","terminalOutcome":{"kind":"terminal_non_success","disposition":"blocked","cause":"completion_hold_dead_end","occurrence":"run_5CeU7zEd"}}] final phase: terminal_non_success
```

Phase 1 (drain in flight ⇒ `terminal_non_success` 0) is the I09 withholding.
Phase 2 was at first NOT observed: the barrier re-evaluation committed nothing.
The cause was then read from the real seam
(`sdk-session-event-coordinator.ts:4413`): on the interrupted-run path the
completion-commit **marker is absent**, so the method takes the marker-missing
branch, calls `settleRequiredResultConsumption()` and returns — it never re-runs
the terminal decision. The real admitted trigger is the **re-delivery** of the
terminal event after the drain released, which commits exactly one truthful
completion dead end bound to the accepted occurrence. **No production change
was needed**; the earlier "residual defect" possibility is refuted.

### Cumulative executed rows on the repaired subject (63)

| Suite | Result |
| --- | --- |
| host-lifecycle (W3.1–W3.5, E01, E02, E03, E07, E08, E15, E18, E19, E22/E24, E23×2, W2b, diagnostics-OFF RED) | 19/19 |
| `opd03-c3-e20.integrity-fault-admission` | 11/11 |
| `opd03-c3-e26.pause-admission-census` | 9/9 |
| webview `opd03-c3-e11.terminal-surface` | 4/4 |
| webview `opd03-c3-e25.activity-status` | 4/4 |
| `opd03-c3-w2c.host-resume-guard` | 5/5 |
| `opd03-c3-e04e05e17.occurrence-and-failclosed` | 6/6 |
| `opd03-c3-e06e16.conservation-of-other-authorities` | 5/5 |

### Roster gap remaining (measured)

No dedicated C3-named witness yet for **E09, E13, E14, E21**; **E10** is
covered only at the kernel seam (the two operator-cancellation writers) and its
full coordinator-level owner/action behaviour is still owed.


## S5 addendum, part 12 — E13/E14 strict restore witnesses

Commit `3ef92802a957a68583f279fb4e9ca2be244d911f` (tree
`638a9f0926ee614b5f4fa4c5a8eced4e02cbcc4d`), tree clean.

New suite
`apps/vscode/src/sdk/__tests__/opd03-c3-e13e14.terminal-disposition-restore.test.ts`
— **5 tests, 5 passed**. Real codec:
`src/sdk/terminal-disposition-restore.ts` (`restoreTerminalDisposition`,
`restoredDispositionForbidsResume`, `toPersistedTerminalDisposition`) — the
module the host resume / history-reopen path consumes at
`sdk-task-start-coordinator.ts:765`. No mocked codec.

| Row | Delivered |
| --- | --- |
| **E13** | a well-formed persisted record restores the SAME typed non-success (disposition `blocked`, cause `completion_hold_dead_end`, occurrence); `restoredDispositionForbidsResume` true (I07); the persisted→restored→persisted round trip is **lossless** |
| **E13** | BOTH closed dispositions restore (`blocked`, `internal_execution_error`), each forbidding same-occurrence resume |
| **E14** | an ABSENT record (`undefined`/`null`) restores to `undefined` and does NOT forbid resume — success, a genuinely actionable pause and legacy records keep incumbent semantics |
| **E14** | a PRESENT-but-insufficient/malformed record restores conservatively to `unknown_non_success` for 12 distinct malformed inputs: never dropped to `undefined`, still forbids resume, fabricates NO cause field, never success |
| **E14** | an `unknown_non_success` record re-persists to `undefined`, so a fabricated durable cause is structurally impossible |

### Cumulative executed rows on the repaired subject (68)

host-lifecycle 19 · E20 11 · E26 9 · E11 4 · E25 4 · E12 5 · E04/E05/E17 6 ·
E06/E16 5 · E13/E14 5.

### Roster gap remaining (measured)

**E09** and **E21** have no dedicated C3-named witness; **E10** is covered only
at the kernel seam (the two operator-cancellation writers) — its full
coordinator-level owner/action behaviour is still owed.


## S5 addendum, part 14 — the I10 repair's regression, its scoped fix, and the conservation sweep

### The regression my own repair introduced (self-caught)

Running the incumbent conservation suites that I had not yet run exposed
**15 failures | 14 passed (29)** across four OPD-01 pause suites, every one
`expected 'execution_stagnation_exhausted' (or another cause) / received
'unavailable'`.

Cause: `buildPauseAuthorityFacts` / `resolvePauseCauseForWriter` are shared by
**two contracts with different evidence authority**:

- the coordinator's **lifecycle classification** route
  (`sdk-session-event-coordinator.ts:1871`) — must be trace-independent and
  fail closed (I10);
- `SdkController.ts:3017`'s **OPD-01 pause-reason projection** route — the
  incumbent qualified contract whose evidence source IS the retained
  abnormal-terminal snapshot.

My blanket removal (commit `258c3fd1d`) applied the strict rule to both, so
every OPD-01 pause-reason projection degraded to `unavailable`. This was not
superseded semantics; it was a regression of 15 incumbent witnesses.

### The scoped fix — commit `274468f7`

Introduced an explicit typed
`PauseAuthorityEvidencePolicy = "operational_only" | "operational_or_retained"`
on `resolvePauseCauseForWriter` and `buildPauseAuthorityFacts`. The default is
the incumbent projection contract (every existing caller keeps its qualified
behaviour); the coordinator lifecycle route opts **in** explicitly with
`"operational_only"`. `readDeclaredDecisionFacts` and the retained-evidence
branch were restored and are reachable **only** under the projection policy.
Verified byte-identical to the original by diff.

### Witnesses honestly rebound, not weakened

- `pause-terminal-occurrence-propagation.opd01c3.test.ts` R1/R2 — their
  `done(reason:"aborted")` carried no `appliedStop`, so the strict route
  produced `terminal_non_success` instead of `resumable` (the correct C3
  outcome for diagnostic-only evidence). Rebound to the **real production
  carrier**: the runtime's committed `appliedStop` record on the same terminal
  event (`readAppliedStopRecord` shape: `schemaVersion:1, runId,
  terminalStatus, applicationOutcome, abortOrigin, stopAuthority,
  stopReason`). The retained trace is still injected and still supplies the
  pause-reason DETAIL. No assertion weakened or removed.
- `opd02.w3-conservation-matrix.test.ts` F8 — same class, same rebinding
  (commit `599e19cb9`), now 20/20 GREEN.

### Green on the committed subject

| Suite | Result |
| --- | --- |
| 4 OPD-01 pause suites (c1 / c2 / c3 / projection) | **29 passed (29)** (was 15 failed) |
| C3 host-lifecycle | **19 passed (19)** — strict policy not undone |
| opd02.w3-conservation-matrix | **20 passed (20)** |
| completion-drain (hce01-w4/w6/w5 + ccuto01) | **30 passed (30)** |
| task-work-ledger completion-hold-dead-end01/02/03 + opd02.w1-red-seam | **11 passed** |
| `verify:turn-phase-contract` | exit 0 — 14 eligible claims, 14 PASS, 0 failed, 0 gaps |
| `verify:lifecycle-transition-contract` | PASS (Charts 01/02/04 synchronized) |

### Pre-existing failures — classified by executed A/B experiment

For each family I temporarily restored the **pre-C3** revisions of both changed
production files, ran the same suite, then restored HEAD from copies and reset
the index (`git status --short` and `git diff HEAD --stat` both empty after
restore; no commit made from the experimental state).

| Failure | Evidence of pre-existence |
| --- | --- |
| `opd01c3c4` 3 failed \| 8 passed (11) | **Identical at HEAD and pre-C3**; retained block and `readDeclaredDecisionFacts` byte-identical |
| `bctl01` 10 failed \| 3 passed (13) | **Identical counts at HEAD and pre-C3 (10 failed \| 3 passed)** |
| `opd02c1` C1-ART-1 (`core.ClineCore:undefined`) | base `vitest.config.ts:852` aliases `@cline/core` to a stub that exports only `toClineCoreStartInput` |
| freshness roster 0 CURRENT / 18 STALE | pre-existing; no STALE reason cites `turn-abort-origin.ts` |

Failure shapes are also structurally unrelated to the seam I touched
(`getCurrentDeferredCompletionBarrier()?.reason` expected
`observation_unavailable`; `h.sendLog.length` expected 1).

### Honest limitations

`opd01c3c5` "C4 unknown interruption …" and the `opd01c4c1` "three genuine
publications … artifact with digests" row were seen failing under the
`opd01c4c1` config but their causation was **not individually isolated** in
this round. They are recorded as UNRESOLVED-ATTRIBUTION, not claimed clean.

### Disposition

D2 — REPAIR=PARTIAL. E03/I10 P0 closed as repaired and verified without
incumbent regression. No attestation, no root attestation, no CURRENT claim.


Commit `baf128be8865b3ed9d371a9b620de8f89f8c6b35` (tree
`b21b635c365577409783ebd186fa6b072b1bfb0b`), tree clean.

### E09 — a task the ledger does not hold is never terminated (5/5)

`apps/vscode/src/sdk/__tests__/opd03-c3-e09.not-applicable-completion.test.ts`
— **5 tests, 5 passed**. Real production decision
`decideCompletionHoldDeadEnd` (`src/sdk/task-work-ledger/completion-hold-dead-end.ts`).
I02: "For NOT_APPLICABLE/answer-only tasks preserve incumbent lawful success
semantics. Do not globally force a ledger onto conversational tasks."

- `hold: undefined` (the ledger does NOT hold completion — conversational /
  NOT_APPLICABLE, or a session still working) ⇒ **never** a dead end;
- an UNKNOWN dead-end observation admits the invocation;
- a ledger that still owes DISCHARGEABLE work is not terminated;
- CONTROL: policy ON + all-blocked ledger ⇒ the dead end DOES terminate (seam
  live);
- CONTROL: `CLINEMM_TWL_COMPLETION_HOLD_DEAD_ENABLED=0` opt-out restores
  incumbent hold-and-re-prompt behaviour.

**A wrong assumption of mine, caught by the CONTROL:** I first wrote the second
CONTROL as "the policy defaults to off". It FAILED (expected false, got true).
`resolveCompletionHoldDeadEndPolicy` (:519) shows the real polarity: the
**default is ENABLED** and the env var is the explicit **disable** opt-out; the
dogfood profile fills only the ABSENT case. I corrected the witness to the real
semantics. No production change was made.

### E21 — NOT_EXECUTED, and structurally so

`classifyAcceptedAppliedStop` / `evaluateAcceptedAppliedStop`
(`sdk-session-event-coordinator.ts:1815–1893`) reconcile by a **synchronous,
immediately-adjacent re-read of the same two providers**
(`markerAppliedStop ?? messageTranslatorState.turnAppliedStopRecord()`), inside
ONE classification call. The attempt is counted **before** the re-read and keyed
by accepted occurrence; a repeat delivery is short-circuited to `exhausted`; an
ownerless event returns `no_owner` without consuming budget.

There is therefore no admission point at which the applied-stop fact can
legitimately become available between the first read and the re-read. Producing
"transient missing evidence becomes available" would require a provider that
mutates mid-classification — a **mocked probe**, which this ACT forbids. E21
remains **NOT_EXECUTED**; no transient was fabricated.

What the code *does* establish (covered by already-GREEN rows, not by E21): the
reconcile is bounded — at most one attempt per accepted occurrence, counted
before the re-read, monotone and durable — an unknown occurrence is a no-op, and
an exhausted budget yields the honest terminal `internal_execution_error`, never
a pause or Resume. That is the E22/E24 durability row in the host-lifecycle
suite (19/19).

### Cumulative executed rows on the repaired subject (73)

host-lifecycle 19 · E20 11 · E26 9 · E11 4 · E25 4 · E12 5 · E04/E05/E17 6 ·
E06/E16 5 · E13/E14 5 · E09 5.

### Remaining gap

**E21** NOT_EXECUTED (structural reason above). **E10** was, at part 13,
covered only at the kernel seam — since closed at coordinator level in part 15.

## S5 addendum, part 15 — E10 coordinator/host-level witness (3/3 GREEN)

Commit `3b7c53aa78259fd9b50174e6c1023a761a6a8f3c` (tree
`4aa655d16f7b6e7a55876305d2e457c4b45cca29`), tree clean.

`apps/vscode/src/sdk/__tests__/opd03-c3-e10.operator-cancel-actionability.test.ts`
— **3 tests, 3 passed**. This closes the E10 gap recorded at part 13 ("covered
only at the kernel seam").

WHAT IS REAL (SYNTHETIC_REAL_PRODUCTION_SEAM): the REAL `TurnStateTracker`
commit seam with the REAL host resolver `resolvePauseCauseForWriter`, wired
exactly as `SdkController.ts:3017` wires it, backed by the REAL compiled Elm
`pause-authority` kernel; plus the REAL durable restore helpers
`restoreTerminalDisposition` / `restoredDispositionForbidsResume`. **No
diagnostic record is captured anywhere in this file**, so the operator's
authority is proven trace-independent (I10).

| Row | Assertion |
| --- | --- |
| 1 | An explicit operator cancellation (`controller-cancel-task`, the writer `SdkController.cancelTask` publishes at `SdkController.ts:7124`) commits `resumable` under that OWNER with `pauseReason.cause === "operator_interruption"` and `diagnosis {kind:"caused", cause:"operator_interruption"}` — not the completion dead end, not a diagnosis fault |
| 2 | ACTIONABILITY separation: `restoreTerminalDisposition(undefined)` (a genuine actionable pause) ⇒ `restoredDispositionForbidsResume` **false** (incumbent resume admission preserved); a `terminal_non_success`/`blocked`/`completion_hold_dead_end` record ⇒ **true** (the terminated occurrence still refuses same-occurrence resume, I07) |
| 3 | AUTHORITY separation: the operator route decides on writer identity alone ⇒ `operator_interruption`; the runtime-interruption writer with NO applied evidence yields `cause: "unavailable"` + `integrity_fault` — it can never inherit the operator cause |

### Cumulative executed rows on the repaired subject (76)

host-lifecycle 19 · E20 11 · E26 9 · E11 4 · E25 4 · E12 5 · E04/E05/E17 6 ·
E06/E16 5 · E13/E14 5 · E09 5 · E10 3.

### Remaining gap

**E21** NOT_EXECUTED (structural reason, part 13).

