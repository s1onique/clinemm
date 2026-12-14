# EAC-01 — Execution authority reconnaissance

ACT: `ACT-CLINEMM-EXECUTION-AUTHORITY-CONVERGENCE-01` (EAC-01)
Epic: `EPIC-CLINEMM-EXECUTION-AUTHORITY-CONVERGENCE-01`
Type: architectural reconnaissance + executable evidence acquisition.
**Production semantic delta: ZERO.** No production file was created or modified.

Companion artifacts in this directory:

- `authority-matrix.tsv` — 40 rows, one per (decision, participating component),
  covering D01–D15.
- `executable-witnesses.md` — 9 executed suites, 88 passing tests, exit codes
  recorded.

## W0 — Repository reconciliation

| Fact | Value |
|---|---|
| ENTRY_HEAD | `4a349f02b47758d9d37ced143ff666e461571442` |
| Branch | `main` |
| Worktree at entry | clean (`git status --short` → no output) |
| Protected stashes | `stash@{0}` "On main: daf01-wip"; `stash@{1}` "WIP on main: b2bf0c6c1 … DURABLE-JOB-OBSERVATION-01-CORRECTION-02". **Both preserved, untouched.** |
| Epic tracking | The epic and this ACT were registered in the canonical Factory Work Ledger; the reconnaissance is tracked as four work items (matrix / recon / witnesses / delivery). |
| Ancestry floor | Not re-established. No repository-trust invariant required a new floor; the existing `SOURCE_HEAD` discipline was reused for citations. |

Relevant recently delivered production changes at ENTRY_HEAD (the material this
reconnaissance had to explain):

- `4a349f02b` / `53821d8ee` — **BCTL01 / BCTL01-C1**: settle the
  stalled-no-progress blocked verdict on the lifecycle; fence the delayed
  verdict.
- `b983f271a` / `fcd39e5e5` / `9702a944b` / `c5f404681` — **TANC-01** family:
  coalesce a terminal notification wake against an already-delivered canonical
  observation; settle the canonical terminal observation at the committed
  tool-result handoff.
- `9bb19d0cc` / `35b835f2f` — **HOBA-01**: host-owned terminal await.
- `e424b2bde` / `e3816d393` / `69124b101` — **ROBC-01 / RORI-01 / RIBR-01**:
  recovery observer boundary capture and the undelivered-instruction boundary
  work (both reported NOT_REPRODUCED / bounded).

Source-qualified vs live-qualified: the corrections above state their witnesses
explicitly (source-level production-seam suites). **Live qualification of this
ACT's scope was not attempted** and is reported as `LIVE: NOT_EXECUTED`.

## Method

- Production seam first: every authority claim in the matrix is bound to a file
  and line range read at ENTRY_HEAD (`STRUCTURAL`), or to an executed suite
  (`REAL_PRODUCTION_SEAM`).
- Roles were assigned from behaviour (what the component reads, what it mutates,
  who consumes the result), never from class or file names.
- Unestablished ownership is recorded as `UNKNOWN` in the matrix rather than
  inferred.
- No diagnostic side effects, no probes, no second model of the behaviour were
  introduced.

## W3 — Representative lifecycle chains

The ACT's analytical vocabulary (request → domain eligibility → lifecycle
authorization → state commit → effect → external observation → observation
consumption → subsequent transition → UI projection) is used only to say WHERE
in the actual order each observation happened. The real order is documented
per chain. `LIVE_UNOBSERVABLE` marks an intermediate that cannot be observed
without adding diagnostics, which this ACT forbade.

### LC01 — normal inference → tool → inference

`newTask/initTask` (`SdkController.initTask:5479`) → `SdkTaskStartCoordinator.initTask:182`
admits the run and commits `streaming` → the runtime dispatches tool calls →
`beforeTool` admission hooks run for EVERY prepared call BEFORE any dispatch
(`before-tool-admission.ts:728`, documented at `:12-19`) → `decideWorkPlaneAdmission:571`
authorizes/denies per call → an admitted call executes → the turn completes →
the completion gate consults the Elm completion authority
(`SdkController.ts:4018`) → on `authorize` the terminal phase is committed by
the session-event coordinator.

Order note: admission is decided ONCE per prepared call, at prep time, not at
dispatch time. The module explicitly does not claim dispatch-time attribution.

### LC02 — background dependency → wait → terminal observation → continuation

`run_commands` backgrounded → `CommandJobManager` owns the job record → the host
owns the terminal observation (`BackgroundNotifyCoordinator.registerMarker:3531`)
→ terminal facts are formed as bounded host-owned facts
(`host-owned-job-observation-delivery.ts:205`) → the continuation enqueue
(`SdkController.ts:1074`) delivers them into the next request → the wake is
settled once (`settleDeliveredNonNotifyObservations:3831`,
`settleObligationCredit:3173`) and a superseded wake is deleted
(`discardQueuedWakeForJobIdOnHost:1347`).

Observations happen BEFORE authorization (the job terminality is observed by the
manager), at decision evaluation (the coordinator decides whether the observation
is consumable), and after commit (the wake settlement).

Witness: witness 4 (`hojo01-q3-conservation`, 6 passing).

### LC03 — successful delivery → authoritative task completion

Completion attempt → Elm completion authority evaluates factual inputs →
closed decision `authorize | hold | failure` (`completion-authority-elm-authority.ts:34`)
→ TS invokes the commit effect exactly once → terminal phase committed with a
closed writerId → projection.

There is **no TS fallback** and no "default authorize": the history note in the
same file records that the previous silent default-Authorize was removed.

### LC04 — operator stop while a dependency is outstanding

`SdkController.cancelTask:6111` → writes `resumable` with writerId
`controller-cancel-task` **before** awaiting anything → `taskControl.cancelTask`
(`sdk-task-control-coordinator.ts:173`) → `clearPending` resolves pending
interactions → `raiseCancelFence` (:262) → `sdkHost.abort` (:274) → session
`setRunning(false)` (:295) → a `resume_task` ask is appended → state published.

Note: the PHASE commit precedes the fence and the abort. That ordering is
deliberate and documented (straggler events must land on the wrong side).

The dependency-outstanding sub-case (a background job still running at cancel)
is `LIVE_UNOBSERVABLE` here: its dedicated composition suite is excluded from
the default vitest suite and was NOT_EXECUTED.

### LC05 — budget exhaustion → execution denial

Established: the CONTINUATION stall budget is enforced by the continuation
stall-enforcement authority (witness 3, 5 passing), and the resulting
`stalled_no_progress` verdict is a closed, typed blocked verdict
(`completion-continuation-control-elm.ts:138`).

NOT established: a token/spend budget denial of execution. No executed suite
asserts one; the path is **NOT_EXECUTED** in this ACT.

### LC06 — repairable qualification failure → permitted recovery

`local-qualification-authority` classifies the failure into a CLOSED vocabulary;
exactly two classes are repairable (`:298-:313`), everything else is a typed
non-repairable cause (`:316-:391`). The session host then records the repair
obligation (`session-host.ts:2892`) and a NON-REPAIRABLE outcome actively CLEARS
a previously recorded repairable signal (`:2885-:2886`) so a stale repairable
verdict cannot be conserved.

The ADMISSION of the repair tool itself (`isQualificationRepairTool`,
`before-tool-admission.ts:157`) is source-verified only; its direct executable
### LC07 — non-repairable qualification failure → denial

Same classification authority, non-repairable branch: the completion-hold
dead-end decision (`completion-hold-dead-end.ts:499`, observed through
`:592`) converts the non-repairable qualification failure into a hold/dead-end
in the incumbent vocabulary, and the TWL policy gate
(`resolveCompletionHoldDeadEndPolicy:382`) decides whether the host applies it.
The run then cannot complete truthfully; the settlement projection reports
`blocked`/`outstanding` rather than a fabricated completion
(`execution-stagnation-settlement.ts:231-:276`).

Witness 6 pins the admission-profile decision but NOT this classification, so
LC07 is only **partially witnessed**.

### LC08 — blocked obligation → external resolution → legitimate continuation

Blocked obligation recorded in the ledger → the model re-establishes ownership
through the ledger control plane (`propose_breakdown` + `select`) → ordinary
work is admitted again because `activeItemId !== null` (`before-tool-admission.ts:575-:581`)
→ work is dispatched → the root item is host-verified → the terminal completion
is committed.

Witness 5 executes exactly this path ("recovered via propose_breakdown + select,
finalized through real dispatch, root host-verified, terminal completed
committed"), together with its discriminator ("obeying the predecessor
conclude-the-run guidance leaves the owed requirement unsatisfied and completion
HELD").

### LC09 — late completion event after task or epoch replacement

The epoch is raised by the cancel fence (`raiseCancelFence`, wired at
`SdkController.ts:3281`) and straggler events are dropped/marked cancelled.
For the stalled verdict, the BCTL01-C1 ownership fence refuses a delayed verdict
that no longer owns the run
(`bcb-blocked-terminal-liveness01-c1.delayed-verdict-ownership.test.ts`, 4
passing). At the settlement layer the record is keyed `(sessionId, runId)` so a
resumed run cannot read a previous run's settlement
(`execution-stagnation-settlement.ts:376`).

### LC10 — repeated terminal notification

A repeated observation for the SAME obligation episode is suppressed by
`sameObligationAlreadyObservationUnavailable`
(`sdk-session-event-coordinator.ts:6249` computed, `:6291` gate), and the
TANC-01 family coalesces a wake against an already-delivered canonical
observation. The dedicated obsolete-wake suite
(`async-terminal-wake-reconciliation01.atwr01.test.ts`) is excluded from the
default vitest config and was **NOT_EXECUTED**; the suppression logic is
source-verified only (**STRUCTURAL**).

### LC11 — stagnation termination competing with productive continuation

The stagnation terminal authority is consulted at the TOOL-RESULT CONTINUATION
boundary, and it deliberately carries ONLY round-shaped facts — no obligation,
blocker or ledger state (`execution-stagnation-settlement.ts:17-:33`). The
completion gate is a DISJOINT seam consulted at completion rejection. A run that
ends by stagnation exhaustion therefore never reaches the completion gate — the
precise defect ESTS-01 addressed, by making the settlement project the committed
ledger state through the incumbent observer instead of adding a second
interpretation.

### LC12 — UI lifecycle status during a terminal or waiting transition

`TurnStateTracker` holds ONE committed snapshot (phase, anchorTs, seq, writerId,
epoch). `setWithWriter:155` is the only mutation; it replaces phase and writer
identity in the SAME mutation so a consumer can never read a phase paired with a
stale writer (`turn-state-tracker.ts:164-:176`). The projection is `get():261`
into the state payload (`SdkController.ts:8778`). The webview keeps only the
newest seq and ignores out-of-order writes (`turn-state-tracker.ts:16-19`).

The blocked-recovery wire field is a pure read-only projection
(`blocked-recovery-projection.ts:55`) that projects ONLY
`observation_unavailable`; `stalled_no_progress` and `delivery_rejected` do NOT
disable the Retry affordance (`:44`).

The failure that motivated BCTL01 is exactly a LC12 failure: the committed phase
was `streaming` 162 s after the last inference event, while the continuation was
suppressed — the projection was truthful about a state nobody had settled.

## W5 — Authority conflict assessment

A candidate is a CONFLICT only when two reachable decisions for the same
transition and scope can actually DISAGREE. Duplicated code and chronological
proximity were not accepted as proof.

### Assessed and rejected — F1: layered stop writers

`SdkController.cancelTask` commits `resumable` (`controller-cancel-task`), then
`SdkTaskControlCoordinator.cancelTask` commits `resumable` again on the
NO-ACTIVE-SESSION branch — but only when the committed phase is not already
terminal (`sdk-task-control-coordinator.ts:234-238`). The second write is a
recovery path predicated on the first write's outcome, documented as the
deliberate alternative to a self-perpetuating no-op (`:198-:221`).

Verdict **F0**: layered admission, not competing authority — they cannot
disagree because the second is guarded by the first.

### Assessed and rejected — F4: projection influencing execution

The projections in scope are pure and read-only
(`blocked-recovery-projection.ts:44,55`). `currentWriterId` / `currentEpoch` are
read by decision code (`SdkController.ts:3629`), but they are COMMITTED
identities replaced in the same mutation as the phase
(`turn-state-tracker.ts:164-:176`), not a projection's independent inference.
The webview only drops stale seq.

Verdict **F0**.

### Assessed and rejected — F2: multiple mutable representations

Many mutable stores exist, but each owns a DIFFERENT object:

| Store | Owns | Lifetime |
|---|---|---|
| `TurnStateTracker` | committed phase + writer + epoch | one turn |
| `TaskStateShadow` | observational replica | one task (diagnostics) |
| BCB barrier marker | the hold + preserved reason | one obligation episode |
| Elm kernels (completion authority, CCB, deferred barrier, background notify, task header) | own domain models | per session / per request |
| `CommandJobManager` | job records | per job |
| `BackgroundNotifyCoordinator` | obligation / observation credit | per session+task+job |
| settlement record map | `(sessionId, runId)` settlement | per run, bounded 64 |
| `TaskOperationFence` | task-open generation | per task-open intent |
| `MessageIdMinter` | event epoch | per conversation/replica |

Exactly ONE store is authoritative for the displayed phase; the rest are domain
state or explicitly observational. Verdict **F8** — not a defect.

### Candidate C-1 — F7 with an F5 mechanism: settlement ownership at the stagnation stop

Historical half (documented by ESTS-01): a run stopping by stagnation exhaustion
"is terminated WITHOUT BEING SETTLED" — nothing read the committed obligation
state at that stop and the run was projected as generic `resumable`
(`execution-stagnation-settlement.ts:34-:44`).

State at ENTRY_HEAD: the settlement IS production-reachable. The host consults it
once per terminal decision at the stagnation seam
(`cline-session-factory.ts:2130`), records it under `(sessionId, observation.runId)`
(`:2142`), and the terminal telemetry publication reads it back
(`session-host.ts:1625`, `withSettlement`). Absent stays absent; unreadable is
`unknown`, never `settled`.

Lifetime half (F5), recorded by the BCTL01 commit (`3b740fc0d`): the two BCB
phase writers could not settle the blocked verdict because the held-phase
publication is suppressed while the marker's PRESERVED reason is
`observation_unavailable`, and the blocked-observation publication is suppressed
by `sameObligationAlreadyObservationUnavailable` — both keyed on a reason "pinned
by the PREVIOUS obligation episode" (`sdk-session-event-coordinator.ts:4849`,
`:6249`, `:6291`). A fourth writer now settles the EXISTING `error` phase
(`:4877`).

So the transition's ownership lifetime (obligation episode) and the settlement's
lifetime (run) differ, and a required phase transition had NO owner until that
writer was added. The executor also RECOMPUTES the suppression predicate from
marker state instead of consuming the decision that produced the verdict — the
F3 shape.

- Can the decisions disagree? YES in principle (a suppression keyed on a previous
  episode's reason can withhold a publication the current episode's verdict would
  permit). Not demonstrated to fire at HEAD.
- Conservation already present: late-verdict ownership fence (BCTL01-C1),
  `(sessionId, runId)` key, run-scoped settlement record.
- Evidence strength: **STRONG for the historical defect** (documented cause +
  LIVE incident `manual-incident-mxmjs2yo-2-3ljps6`), **WEAK for a live
  regression at HEAD** (no executed witness failed).
- Smallest discriminator for EAC-02: replay an obligation-episode transition in
  which episode N+1's verdict differs from episode N's preserved reason, holding
  the preserved-reason suppression as the only variable, and assert EXACTLY ONE
  phase write per terminal verdict.

### Candidate C-2 — F1: two supersession mechanisms for task opening

`TaskOperationFence.begin()`/`isCurrent()` and the coordinator's
`taskViewGeneration` both exist, and `clearTaskWithFence` advances BOTH "so an
in-flight `showTaskWithId` also observes the supersession"
(`sdk-task-control-coordinator.ts:365-:396`).

- Can they disagree? No — both are monotonic and only ever reject more work.
  They can only be REDUNDANT.
- Evidence strength: **MEDIUM (source-only)**; no executed witness isolates one
  from the other.
- Discriminator: remove the task-view generation while holding the fence fixed
  and observe whether a task-open supersession witness changes outcome.

### Candidate C-3 — dead decision surface (not an F-class defect)

`authorizeAutomaticSuccessorDispatch`
(`turn-abort-containment-authorization.ts:141`) has **no production caller** — it
is invoked only by its own ABOC01 test, and the module documents that it is a
pure decision surface consulted by no production dispatch path. It owns no
transition and authorizes nothing: an UNQUALIFIED decision boundary, not a
competing authority.

### Confirmed conflicts

**NONE.** No pair of reachable decisions was shown to be able to disagree for the
same transition and scope at ENTRY_HEAD.

## W6 — Existing Elm authority assessment

Production-reachable at extension activation (`apps/vscode/src/extension.ts`):

| Kernel | Activation site | Gate |
|---|---|---|
| completion authority | `initializeElmAuthorityRuntime` (`:849`) | unconditional — NO OFF mode, no silent fallback (`completion-authority-elm-authority.ts:4-6`) |
| task header orchestration | `setTaskHeaderElmProductionKernelPath` (`:871`) | unconditional |
| completion-continuation control | `setCompletionContinuationControlElmProductionKernelPath` (`:880`) | unconditional |
| background notify authority | `setBackgroundNotifyAuthorityElmProductionKernelPath` (`:892`) | unconditional |
| deferred completion barrier | `setDeferredCompletionBarrierElmProductionKernelPath` (`:905`) | unconditional |

The feature-GATED variants are TWL policies, not the Elm kernels. Registry ids
observed in `dogfood-feature-profile.ts`: `twl-work-plane-admission`,
`twl-control-plane-bound`, `twl-completion-hold-dead-end`,
`twl-semantic-attestation`, `twl-executable-qualification`,
`twl-local-qualification-selection`, `twl-progress-sensitive-renewal`,
`autonomous-execution-resource-grant`, `task-state-shadow-differential`,
`tanc-committed-observation-coalescence`, `hep-compaction-shadow`,
`recovery-observer-boundary-capture`.

Does TypeScript independently reproduce an Elm decision?

- Completion gate: **NO.** No fallback; a missing runtime asset yields a
  fail-closed `failure` classification (`completion-authority-elm-authority.ts:34`).
- Blocked verdict: **PARTIALLY.** The verdict is Elm-owned, but the EXECUTOR
  recomputes `sameObligationAlreadyObservationUnavailable` from marker state
  instead of consuming the decision that produced the verdict.

Persistence/restart: the Elm kernels hold in-memory per-session models; the
settlement record is host-side in-memory and bounded (64), so a host restart
loses it and publishes NO settlement rather than a reconstructed one
(`execution-stagnation-settlement.ts:344-:348`). That is the fail-closed
direction.

### Alternatives, in strict preference order

**A — EXISTING_AUTHORITY_SUFFICIENT (selected).** Each lifecycle transition in
scope has an established owner, the verdicts are already Elm-owned, and the
concrete defects found were ownership/composition gaps that were closed by
bounded writers and projections — not by adding kernel responsibilities. No pair
of authorities was shown to be able to disagree.

**B — EXISTING_ELM_AUTHORITY_EXTENSION_JUSTIFIED (not established).** A kernel
extension would be justified only if an incumbent decision path became
unnecessary. The only candidate is the executor's recomputation in C-1, and the
BCTL01 record explicitly states both suppressions are CORRECT and were left
untouched — so no incumbent decision path is demonstrably removable today.

**C — NEW_BOUNDED_KERNEL_JUSTIFIED (not established).** No decision in scope
lacks a coherent existing owner.

## W7 — Architectural baseline

Counted by DECISION, SCOPE and LIFETIME — never by function, file, conditional
or line of Elm.

| Metric | Value | Method |
|---|---|---|
| `LIFECYCLE_DECISIONS_IN_SCOPE` | 15 | D01–D15 as specified by the ACT |
| `DECISIONS_WITH_ESTABLISHED_OWNER` | 14 | a single component identified in the matrix as the authority for the transition, at a source-verified seam |
| `DECISIONS_WITH_UNKNOWN_OWNER` | 1 | **D08** — the repairable-recovery ADMISSION step: the classification is owned (`local-qualification-authority`), but the admission of the repair tool (`isQualificationRepairTool`) has no executed witness and its composition with the work-plane decision was not established |
| `CONFIRMED_REDUNDANT_AUTHORITIES` | 0 | no pair of reachable decisions shown to disagree |
| `CANDIDATE_REDUNDANT_AUTHORITIES` | 2 | C-1 (settlement ownership / reason-keyed suppressions) and C-2 (two supersession mechanisms). C-3 is a dead surface, not redundant authority |
| `INDEPENDENT_MUTABLE_AUTHORITY_STORES` | 9 | the W5 store table, counting the Elm kernel models once as a family |
| `PRODUCTION_REACHABLE_ELM_KERNELS` | 5 | activated unconditionally in `extension.ts` (W6 table) |
| `UNQUALIFIED_DECISION_BOUNDARIES` | 1 | `authorizeAutomaticSuccessorDispatch` — present, tested, no production caller |
| `EXECUTABLE_WITNESSES_PASSED` | 9 | 9 suites, 88 tests, all exit `0` |
| `EXECUTABLE_WITNESSES_FAILED` | 0 | — |
| `EXECUTABLE_WITNESSES_NOT_EXECUTED` | 4 | repair-tool admission (D08); repairable/non-repairable classification (D08/D09); cancel-while-dependency-outstanding (LC04); obsolete-wake reconciliation (LC10). A token/spend budget denial is additionally NOT_EXECUTED |

Method caveat: `INDEPENDENT_MUTABLE_AUTHORITY_STORES` treats the five Elm kernel
models as one family; counted per kernel it would be 13. The family count is the
honest lower bound, and the per-kernel figure is reported as **UNKNOWN** because
several kernels hold session-scoped state with lifetimes this reconnaissance did
not enumerate.

## W8 — Smallest successor

Is there a consolidation opportunity? **A bounded candidate, ranked first — but
NOT a demonstrated authority conflict.**

### Primary candidate for EAC-02 (C-1, the only one proposed)

- **Failure hypothesis (explicitly a hypothesis, not an established defect):** the
  blocked/stalled verdict's TERMINAL SETTLEMENT is distributed across phase
  writers whose publication predicates are keyed on an obligation EPISODE, while
  the settlement record is keyed on a RUN. When episode N+1's verdict differs
  from episode N's preserved reason, a publication can be withheld that the
  current verdict would permit, and no single owner decides "given this verdict,
  what is the terminal settlement".
- **Production seam:** `sdk-session-event-coordinator.ts` —
  `applyBlockedCompletionContinuationOutcome:4527`, held-phase suppression
  `:4849`, suppression recomputed `:6249`/`:6291`, settlement writer `:4877`;
  `cline-session-factory.ts:2130`/`:2142`; `session-host.ts:1625`.
- **Existing owners:** completion-continuation-control Elm kernel (verdict),
  deferred-completion-barrier Elm kernel (hold), SdkSessionEventCoordinator
  (phase execution), host settlement projection (obligation truth).
- **Suspected mechanism:** F7 (a required transition lacked an owner; patched by a
  fourth writer) with an F5 lifetime mismatch (episode vs run).
- **Proposed RED witness:** an episode-transition fixture where the preserved
  reason differs from the current verdict, asserting EXACTLY ONE phase write per
  terminal verdict; RED shows either zero writes (stranded active phase) or two
  conflicting writes.
- **Causal discriminator:** hold the preserved-reason suppression fixed and vary
  ONLY the episode↔verdict relation.
- **Necessity / ablation:** disable the `...-stalled-no-progress` writer and show
  the repaired strand returns; then show the incumbent suppressions alone are
  insufficient.
- **Authority expected to REMAIN:** both Elm kernels, the coordinator's phase
  executor, the run-scoped settlement record, the late-verdict ownership fence.
- **Authority expected to DISAPPEAR:** the executor's recomputation of
  `sameObligationAlreadyObservationUnavailable` as a SETTLEMENT gate — and only
  if the discriminator shows it can withhold a legitimate settlement.
- **Independent authorities that MUST be conserved:** TWL ledger obligations and
  allocation, executable/qualification verdicts, approval policy, observation
  capacity budget, operator-stop authority, and every Elm kernel boundary.
- **Explicit exclusions:** no new kernel, no new phase value, no wire/protocol
  change, no new telemetry infrastructure, no change to the same-episode
  held-phase suppression (it is correct as recorded), no weakening of operator
  stop.

### Ranked alternatives (not proposed)

2. **C-2** (dual supersession: fence generation vs task-view generation) — lower
   correctness impact, source-only evidence, cheap discriminator, no observed
   incident.
3. **C-3** (dead `authorizeAutomaticSuccessorDispatch` surface) — documentary;
   removing it is hygiene, not consolidation.

### Disposition rule for EAC-02

EAC-02 is not frozen. If its RED does not reproduce the hypothesis above, the
honest outcome is **closure of this epic**, with C-1 recorded as a bounded
implementation observation and C-2 left to ordinary hygiene. No further
consolidation ACT should be created on the strength of this reconnaissance
alone.

## Limitations

- **No LIVE evidence.** No live model request and no VSIX dogfood run (out of
  scope for this ACT); `LIVE: NOT_EXECUTED`.
- The Elm inventory is by ACTIVATION SITE, not exercised behaviour; only two
  kernels appear in the executed witness set (completion-continuation control,
  deferred barrier).
- `D08` ownership remains UNKNOWN, so AC02 is fully closed for 14 of 15 rows only.
- Two required witness shapes (LC04 dependency-outstanding, LC10 obsolete wake)
  are excluded from the default vitest suite and were NOT_EXECUTED.
- `INDEPENDENT_MUTABLE_AUTHORITY_STORES` is a family-level lower bound.
- The C-1 lifetime mismatch is inferred from a commit record plus source; it was
  NOT reproduced at HEAD.

## Terminal dispositions

- Execution: `EXECUTION_AUTHORITY_RECON_COMPLETE`
- Architectural: `A — EXISTING_AUTHORITY_SUFFICIENT`
