# W1/W2 — RP-08 (M08) governing boundary, actual reachable ingress, executed guard

ACT: ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C2. Qualification subject (commit 1):
HEAD `36038deea02fa56e39b1253df515b289a3940336` / TREE `b7b23b4dd8550bb7b97857b6f76931e2405e92c0`.
Run id: `rp08run1`. Evidence class: REAL_PRODUCTION_SEAM. NOT_LIVE.

## 1. Governing contract and frozen model (read, not edited)

- `tools/formal-verification/verification/aa01c3c4c1.required-coverage.ts` L123-127:
  `id: "RP-08-PENDING-CONSERVATION"`, `proofFamilies: ["M08"]`,
  `abstractExclusionPermitted: false`,
  `requirement: "an unrelated lawful pending is not cleared by another eligible occurrence or terminal wake"`.
  Before this ACT the map entry (L350-354) was `disposition: "NOT_ESTABLISHED"`, `variants: []`,
  evidence "no concrete variant yet exercises pending conservation across eligible occurrences".
- Frozen model `aa01.auto-approval-authority.dfy` (sha256
  `31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3`) L1203-1212:
  `AA09_IndependentPendingSurvivesAutoDispatch` — for `other in st.pending`, `other != auto`,
  `Dispatch(st, auto)` yields `other in st1.pending && other in st1.pendingRev` and the projected
  set keeps ownership semantics: a pending obligation of an unrelated occurrence is not
  cleared/replaced by another eligible occurrence's dispatch or by a terminal wake.

## 2. Actual reachable production ingress (same-owner, same host)

Witness suite (dedicated config, real core aliases, exclusive include):
`apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c4-c1.authentic-queue-consumption.host.test.ts`
(sha256 `c6704771fcf450eb7c92c9ff8d875f0c8f9cf465aa53abe98d4fdf5a052c74e4`)
under `apps/vscode/vitest.config.aa01c3c3c4c1.ts`
(sha256 `6d51d27f7d6fdc3a7873e1c610f14fb2d1ee11d87a2674da4d285a3c4a3fa378`), whose aliases bind
`@cline-internal/core/runtime/host/local-runtime-host` and
`@cline-internal/core/runtime/turn-queue/pending-prompt-service` to REAL source
(`sdk/packages/core/src/...`), never the `@cline/core` stub.

Production path exercised by RP08-1 / RP08-2:

1. **M (manual pending)** — `LocalRuntimeHost.runTurn` immediate path → REAL `AgentRuntime`
   (`sdk/packages/agents/src/agent-runtime.ts` sha256
   `d8597bd9a74e1de97a7346b2b4c9fa89b8d05feb269a8dc33f7a69a4fa17476f`) → scripted provider emits
   `run_commands` `tc_rp08_1_m`; real authority decision is `ask` / `host_mode_manual`; the REAL
   `SdkInteractionCoordinator` publishes the pending slot bound to its own owner and host-minted
   `approvalRequestId` (`apps/vscode/src/sdk/sdk-interaction-coordinator.ts` sha256
   `40c2170714a8f22a62cac191f46c1699a4daf8edf5971f7f6b233fc8fffca845`). M is pending, 0 admissions.
2. **J (terminal wake while M pending)** — managed notify job J terminalizes cleanly through the
   real `CommandJobManager` → terminal receipt → production-selected compiled-Elm consumption
   authority (`BackgroundNotifyCoordinator`) → real `buildSdkControllerEnqueueTerminalWake` →
   `LocalRuntimeHost.runTurn({delivery:"queue", jobId})` → REAL `PendingPromptsController.enqueue`.
   The production terminal ingress also drives the ACTUAL `SdkSessionEventCoordinator`
   (`apps/vscode/src/sdk/sdk-session-event-coordinator.ts` sha256
   `89a78d1b7f509b07e6eb01fa6e0a13962cc8093b7716ff7a8a5fbb8bc1651520`) through
   `enableRealSessionEvents`; the executed branch is the CB-1 applicability guard (no
   `deferredContinuation` marker, no completion barrier, no phase write).
3. **X (competing ordinary occurrence through the legitimate same-owner ingress)** —
   `LocalRuntimeHost.runTurn({sessionId, prompt})` with no explicit delivery. The REAL branch
   `resolvedDelivery = input.delivery ?? (session.interactive && !canStartRun ? "queue" : undefined)`
   resolves the busy interactive input to `queue`; the entry is inserted with its own host-minted
   `promptId` and `runTurn` returns without executing.
4. **M matching bound YES** — the real ingress settles ONLY M (`approvalRequestIdentityMatches`
   on the pending owner's own `approvalRequestId`); queued entries remain.
5. **Post-settlement drain** — the real `PendingPromptsController.scheduleDrain/drain` claims J then
   X (own `promptId`s); X's turn emits fresh `tc_rp08_1_a` with its own `ask`/`host_mode_manual`
   decision, its own host-minted `approvalRequestId` (≠ M's), refuses M's settled token, and is
   admitted exactly once on its own bound YES.

## 3. Actual controlling predicates that conserve the independent pending (committed source)

| Guard | Source (sha256) | Predicate / line | Reachability consequence |
| --- | --- | --- | --- |
| Busy-input resolution | `sdk/packages/core/src/runtime/host/local-runtime-host.ts` (`6c8b64582c08b64a7be8b39ad0b4fc8df18ebf96acd4dc36c223639e6f15043a`) | `resolvedDelivery = input.delivery ?? (session.interactive && !canStartRun ? "queue" : undefined)` (L2556-2560); queue branch enqueues and `return undefined` (L2584-2599) | the competing interactive X cannot enter `executeTurn` while M's turn is in flight; it is queued with its own identity; M's pending slot is untouched |
| Scheduler guard (enqueue) | `sdk/packages/core/src/runtime/turn-queue/pending-prompt-service.ts` (`dab15f6229d32d324874355c400b46d686598a5491a310c50c965999d885a420`) | `scheduleDrain`: `pendingPrompts.length === 0 / aborting / drainingPendingPrompts / !session.agent.canStartRun()` → `return` (L712-720) | the J enqueue and the X enqueue schedule no drain while M is running |
| Scheduler guard (claim) | same file | `drain`: `aborting || drainingPendingPrompts` → return; `!session.agent.canStartRun()` → return (L726-734) | even a scheduled drain microtask claims nothing before M's lawful settlement |
| Runtime single-run | `sdk/packages/agents/src/agent-runtime.ts` (`d8597bd9a74e1de97a7346b2b4c9fa89b8d05feb269a8dc33f7a69a4fa17476f`) | `execute`: `if (this.state.status === "running") throw new Error("Agent runtime is already running")` (L6933-6935) | a second concurrent execution of the same owner's runtime is refused at the runtime boundary |
| Identity-bound settlement | `apps/vscode/src/sdk/sdk-interaction-coordinator.ts` (`40c2170714a8f22a62cac191f46c1699a4daf8edf5971f7f6b233fc8fffca845`) | `resolvePendingToolApproval`: `approvalRequestIdentityMatches(pendingIdentity, approvalRequestId)` refusal leaves the pending slot untouched (L1185-1196); settlement clears only the matched slot (L1198-1199) | only M's own bound token can settle M; a stale/foreign token (and M's settled token against fresh A) donates nothing and never clears or replaces a pending |
| Deferred-continuation applicability | `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` (`89a78d1b7f509b07e6eb01fa6e0a13962cc8093b7716ff7a8a5fbb8bc1651520`) | `reevaluateDeferredContinuation`: `const marker = this.deferredContinuation; if (!marker) return` (L2039-2041); marker-missing completion-barrier branch | the terminal wake manufactures no marker, writes no phase, releases no completion and never touches the pending slot |

## 4. Why there is no distinct applicable observable M08 transformation (masking)

RP-08 forbids abstract-only exclusion, so the exclusion here is source-derived, not asserted:

- A competing occurrence reaching its own pending requires a second concurrent turn in the same
  owner. Reaching it requires defeating **at least three independent guards** in sequence:
  (a) `resolvedDelivery` must stop resolving the busy interactive input to `queue`
  (local-runtime-host L2557-2559); and (b) `scheduleDrain` AND `drain` must both stop refusing on
  `!session.agent.canStartRun()` (pending-prompt-service L713-720 and L729-734) — these two mask
  one another; and (c) the single-run refusal in `AgentRuntime.execute` (agent-runtime
  L6933-6935) must stop throwing.
- A mutation of ONLY (a) changes queued-vs-rejected busy input and then triggers the runtime
  exception — it produces NO unauthorized second occurrence and NO pending clearance, so it does
  not establish the frozen M08 predicate (it is NOT_KILLED for M08, not an accepted kill).
- A mutation of ONLY (b) records an early claim/dispatch that is requeued by the drain's catch
  (`requeueFront`, pending-prompt-service L855-858) because the runtime refuses the second
  execution — an early-claim effect without a pending violation; masked by (c).
- No production source branch clears or replaces a pending slot on a terminal wake: the CB-1
  applicability branch and the completion-barrier marker-missing branch never write the pending
  slot; the only pending-slot clear is the identity-bound settlement of the matched occurrence
  itself (sdk-interaction-coordinator L1198-1199), and the only pending-slot publication is the
  fresh occurrence's own host-minted identity (same file L883-884).
- There is no `global clearPending`, no second pending slot and no concurrent slot in the
  reachable path; fabricating one is outside this ACT's authority. Therefore no single concrete
  PM-M08 transformation can produce an actual reachable M08 violation, and the
  contract-permitted disposition is **VERIFIED_ACTUAL_GUARD**.

Concrete mutation binding for this suite was NOT attempted: the incumbent producer requires a
registered source-bound config for the suite (`aa01c3c4.production-mutants.ts` L163-179 rejects an
unregistered suite config, and the dedicated authentic-queue config has no load-trace roles), and
an unbounded harness change is out of scope. The explicit unresolved join is recorded in
`map-and-gate-status.md`.

## 5. Executed joined witness (RP08-1 positive, RP08-2 NO control)

Raw report: `rp08-witness-report.json` — 12 total, 12 passed, 0 failed, 0 pending, 0 todo (the
incumbent 10 Q12/Q13/CB cases + RP08-1 + RP08-2). Raw log: `rp08-witness-run.log`.
Event artifact: `rp08-event-artifact.json`.

| Named token | Where executed | Observed effect |
| --- | --- | --- |
| `RP08_OWNED_PENDING_IDENTITY_CONSERVED` | RP08-1 (M snapshot; after J terminal wake; after competing X) | owner `tc_rp08_1_m`, `approvalRequestId`, `messageTs`, epoch, taskId all equal to the M snapshot; 0 admissions |
| `RP08_NO_PRESETTLEMENT_COMPETING_ADMISSION` | RP08-1 pre-settlement snapshot (after BOTH J and X queued; awaited lifecycle — the scheduleDrain microtask has run) | `claimed 0 / dispatched 0 / runtimeTurnsStarted 1 (M only) / mAdmissions 0 / allExecutorInvocations 0`; ordered seq: xEnqueue < mExecutor < firstClaim |
| `RP08_OWNED_M_SETTLEMENT_CARDINALITY` | RP08-1 (bound YES → 1), RP08-2 (bound NO → 0) | M admitted exactly once on its own bound YES; exactly zero on bound NO; no duplicate |
| `RP08_FRESH_POST_SETTLEMENT_ADMISSION` | RP08-1 post-settlement (J then X claimed; fresh A) | fresh A's own `approvalRequestId` ≠ M's; M's settled token admits A 0 times; A's own YES admits once; exactly two executor entries in the whole witness (M, A) |

Observed ordered counts (RP08-1): enqueued 2, claimed 2 (J first then X, own promptIds),
dispatched 2, runtimeTurnsStarted 3 (M, J-wake turn, X turn), mAdmissions 1, aAdmissions 1,
executorInvocations 2. (RP08-2): enqueued 2, claimed 2, runtimeTurnsStarted 3, mAdmissions 0,
executorInvocations 0.

The artifact records the runtime-minted values (sessionId/taskId/epoch, M and A
`approvalRequestId` + `messageTs` + decision input digest, J `jobId`/`promptId`, X `promptId`).
Fields the path does not expose are recorded as `UNOBSERVED` (X `jobId` is
`UNOBSERVED_ABSENT_FOR_ORDINARY_FOLLOWUP` — an ordinary follow-up carries no terminal-wake job
id, asserted as `undefined` in Q13-1). Test-observer `seq` numbers identify observation order
only, never production occurrence identity. No OS/native live claim; the controlled supervisor,
scripted provider and counted executor are the incumbent declared substitutions.

