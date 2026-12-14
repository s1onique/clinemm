# ACT-CLINEMM-BCB-BLOCKED-TERMINAL-LIVENESS-01 — evidence

Disposition: `BCB_BLOCKED_TERMINAL_LIVENESS_SOURCE_QUALIFIED`

> **A task that cannot complete successfully must still be able to stop correctly.**

## 1. Repository and incident identity

| Field | Value |
| --- | --- |
| `ENTRY_HEAD` | `b983f271a877c9227a69e93b93f74eba912bbb6a` |
| `ENTRY_BRANCH` | `main` |
| `ENTRY_TREE` | `45a13460cae854a34fb7a98ec51383c7f5e3ca53` |
| `INCIDENT_SOURCE_HEAD` | `251667f999638c832710f691c9bf8153e617c98d` |
| `INCIDENT_SOURCE_ANCESTRY` | ancestor of `ENTRY_HEAD`, 17 commits behind (`git merge-base --is-ancestor`) |
| `INCIDENT_ARCHIVE` | `~/Downloads/clinemm-incident-manual-incident-mxmjs2yo-2-3ljps6.zip` (82 617 bytes) |
| `INCIDENT_ARCHIVE_SHA256` | `69a1df6daac96413de09d461f295db0c0f046938dd8455bb942aadc94f1395b8` — **VERIFIED**, matches the frozen value |
| `WORKTREE_STATUS` (entry) | clean; two protected stashes conserved (`daf01-wip`, `DJO-01-CORRECTION-02` WIP) |
| Incident task identity | session/task `1797207726206_6vmjz`, epoch 8, coordinator `coord-1`, barrier `barrier-coord-1-1797207726206_6vmjz-…-8-7` |

The archive's `build-identity.json` reports `provenanceVerification: VERIFIED`, the same
`sourceHead`, and extension version `4.1.26-251667f99`.

Intervening repairs reviewed on the 17 commits between the incident source and the entry
HEAD: `TANC-01` ×4 (terminal-await notification coalescence / committed-observation
suppression), `HOBA-01` ×3 (host-owned background await), `LGEC-01`, `SROR-01`. None of
them settles a typed `stalled_no_progress` blocked verdict on the lifecycle.

## 2. Production seam and authority map

Sole owner of the completion hold: `apps/vscode/src/sdk/sdk-session-event-coordinator.ts`.

| Boundary | Symbol |
| --- | --- |
| completion hold marker | `deferredCompletionBarrier` |
| barrier re-evaluation | `reevaluateDeferredCompletionBarrier` |
| required-result settlement | `settleRequiredResultConsumption` |
| continuation eligibility / dedupe / delivery | `enqueueCompletionContinuationIfHeld` |
| **typed blocked-outcome publication** | `applyBlockedCompletionContinuationOutcome` |
| BCB registration + held-phase publication | `session-event-bcb-hold-resumable` writer |
| blocked observation publication | `session-event-bcb-blocked-observation-unavailable` writer |

Continuation authority: `completion-continuation-control-elm.ts`
(`pickContinuationDirectiveForPublication` → the REAL Elm kernel;
`fail_closed` reasons `stalled_no_progress`, `observation_unavailable`, …).
U0..U11 first-divergence counters: `completion-continuation-upstream-runtime.ts`.
Phase vocabulary / writer ownership: `turn-phase-contract.ts` (`TURN_PHASE_WRITER_MAP`).

Representations (incident §1.6) explained: the `notificationMarkers` / `primaryReceipts`
counters belong to the background-notify coordinator's observation capacity, while the
barrier marker is a coordinator-local completion-hold record keyed by
`(sessionId, taskId, epoch)`. They are **differently scoped**, not reconciled; the incident's
`heldTerminalResults: 0` therefore never implied that the completion obligation was settled —
the obligation was expressed by the held-job count/list projections, which still reported 1.

## 3. Executed RED and causal discriminator

Witness: `apps/vscode/src/sdk/__tests__/bcb-blocked-terminal-liveness01.bctl01.test.ts`
(C01). Run against `ENTRY_HEAD` **before** any production change:

```text
AssertionError: expected 'streaming' to be 'error'
```

with the conservation assertions in the same run already holding: exactly one continuation
delivered, `blockedOutcomeStalledNoProgress === 1`, phase neither `completed` nor
`awaiting_followup`. Required RED predicate satisfied: completion unauthorized, no
autonomous progress driver remaining, no blocked/terminal settlement, lifecycle still active.

Executed writer chronology of the witness (temporary probe, removed):

```text
1. streaming / session-event-pending-prompt-submitted      (turn start)
2. resumable / session-event-bcb-hold-resumable            (attempt K hold)
3. error     / session-event-bcb-blocked-observation-unavailable (attempt K verdict)
4. streaming / session-event-pending-prompt-submitted      (successor run)
-- second completion attempt: NO WRITE AT ALL --
```

That is structurally identical to the frozen incident `phase-writers.jsonl`
(`task-start-init-task`, `bcb-hold-resumable`, `bcb-blocked-observation-unavailable`,
`pending-prompt-submitted`) plus its "no subsequent committed phase transition is captured".

**Mechanism.** On the second hold, the BCB held-phase publication is suppressed while the
marker's `preservedReason` is `observation_unavailable`, and the blocked-observation
publication is suppressed by `sameObligationAlreadyObservationUnavailable` — both keyed on a
reason pinned by the *previous* obligation episode, not by the deciding one. Both
suppressions are correct in isolation (they must not clobber a live typed verdict). The
decisive deficiency is that the verdict which *does* decide "no further autonomous progress
is possible" — the Elm `fail_closed(stalled_no_progress)` classification consumed by
`applyBlockedCompletionContinuationOutcome` — was published only as a marker reason, a
counter and a runtime-error incident, and **never reached the lifecycle**. An exhaustive
`setTurnPhase` census of the coordinator confirms no blocked/error writer is reachable on
that path.

## 3a. Necessity / ablation

Same seam, same inputs, only the corrective condition differs:

| Condition | Committed phase after the second hold | Verdict |
| --- | --- | --- |
| defective (entry state) | `streaming` | stranded — false `Working` |
| corrected (repair applied) | `error` | truthful blocked disposition |

## 4. Executed GREEN and conservation results

`bun x vitest run --config vitest.config.ts src/sdk/__tests__/bcb-blocked-terminal-liveness01.bctl01.test.ts`
→ **13 passed / 13**. Executed invariants:

```text
UNAUTHORIZED_SUCCESS_COUNT=0          (C09: zero `completed` phase writes across repeated attempts)
DUPLICATE_LOGICAL_CONSUMPTION_COUNT=0 (C02 + C01: delivered-continuation count stays 1)
UNBOUNDED_CONTINUATION_COUNT=0        (C02)
STRANDED_ACTIVE_STATE=false           (C01: ends on `error`)
```

| ID | Scenario | Outcome |
| --- | --- | --- |
| C01 | incident-shaped repeated hold | PASS — no stranded active lifecycle |
| C02 | same unchanged episode | PASS — duplicate continuation suppressed (1 delivery) |
| C03 | material progress (held-set membership shift) | PASS — successor continuation delivered (2), not falsely blocked |
| C04 | two distinct held observations | PASS — both identities handed over, neither consumed; custody conserved |
| C05 | successfully consumed receipt | PASS — marker released, `completed` committed, no `error` |
| C06 | observation unavailable | PASS — no enqueue, `enqueueCompletionContinuationInvoked=0`, obligation NOT consumed |
| C07 | genuine live background owner | PASS — held with `resumable` and **no** typed reason; not falsely blocked |
| C08a | live session, delivery rejected | PASS — typed `delivery_rejected`; no orphan ACTIVE phase; no completion |
| C08b | session disappeared | PASS — obligation dropped with **zero** phase writes (distinct from C08a) |
| C09 | blocked obligation outstanding | PASS — success remains unauthorized; obligation still host-owned |
| C10 | fully qualified task | PASS — normal `completed` via `session-event-turn-complete-completed` |
| C11 | operator cancellation during hold | PASS — no autonomous write, no continuation; operator `resumable` preserved |
| C12 | successor session identity | PASS — zero phase writes, zero continuations, no cross-session mutation |

Assertions read the REAL `TurnStateTracker` committed snapshot, the REAL Elm continuation
directive outcome and the production barrier marker — never a helper return value.

## 5. Executable gates

| Gate | Command | Exit | Result |
| --- | --- | --- | --- |
| host TypeScript | `apps/vscode: bun x tsc --noEmit` | 0 | clean (3 ACT-owned diagnostics found and fixed: optional-counter comparisons) |
| compatibility TypeScript | `bun x tsc --project tsconfig.vscode-compat.json --noEmit` | 0 | clean |
| webview TypeScript | `apps/vscode/webview-ui: bun x tsc --noEmit` | 0 | clean |
| canonical lint | `bun run lint` (biome + `lint:proto`) | 0 | 4019 files checked, no errors |
| targeted witness | vitest `bcb-blocked-terminal-liveness01.bctl01.test.ts` | 0 | 13/13 passed |
| adjacent incumbent suites | vitest `hbop01`, `ccslt01`, `bcbobsrv01`, `bcapt01`, `tpc01` | — | 112 passed / 9 failed — the **identical 9 fail at the unmodified entry state** (revert-and-rerun baseline), so `ACT_INDUCED_FAILURES=0` |

No VSIX was built. `vscode:prepublish` (which packages) was deliberately NOT run; only its
source-only components were executed.

## 6. Production delta

| File | Change |
| --- | --- |
| `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` | one settlement block at the end of `applyBlockedCompletionContinuationOutcome` (the only production behaviour change) |
| `apps/vscode/src/shared/turn-state-writer-provenance.ts` | register `session-event-bcb-blocked-stalled-no-progress` in the closed `TurnStateWriterId` union |
| `apps/vscode/src/sdk/turn-phase-contract.ts` | map that writer to the existing `error` phase (`TURN_PHASE_WRITER_MAP`) |
| `apps/vscode/src/sdk/__tests__/bcb-blocked-terminal-liveness01.bctl01.test.ts` | new witness suite C01–C12 |

Temporary instrumentation: one probe assertion used to print the committed writer chronology.
**Added and removed** in the same session; no diagnostic, flag or protocol field was left
behind (`PERMANENT_PROTOCOL_DELTA=0`).

## 7. Operator handoff

```text
SOURCE_QUALIFICATION   = PASS (source-only components; no packaging)
DOGFOOD_SOURCE_HEAD    = 3b740fc0d427eead361c41e733e6f86df5991dd5
SUBJECT_TREE           = b17182e53015c533d0a8682a0e8488ebdf646241
VSIX_BUILD             = NOT_EXECUTED
EXTENSION_INSTALL      = NOT_EXECUTED
GUI_DOGFOOD            = NOT_EXECUTED
LIVE_QUALIFICATION     = PENDING_OPERATOR
```

Operator procedure: package and install the exact source-qualified subject (`3b740fc0d…`),
record `EXTENSION_VERSION`, `VSIX_PATH`, `VSIX_BYTES`, `VSIX_SHA256`,
`INSTALLED_EXTENSION_VERSION`, `RUNTIME_INSTANCE_ID`, then run the §9 live acceptance
(normal success; deferred completion followed by legitimate observation consumption; blocked
completion with no remaining autonomous progress; genuine live owner; cancellation during a
held completion; successor task after blocked settlement). For the blocked case the acceptance
must establish `UNAUTHORIZED_SUCCESS=false`, `OUTSTANDING_OBLIGATIONS_PRESERVED=true`,
`AUTONOMOUS_RETRY_LOOP=false`, `OPERATOR_RECOVERY_AVAILABLE=true`, `FALSE_WORKING_STATE=false`.

## 8. Residual risk

- **Demonstrated source behaviour:** the missing lifecycle settlement on the
  `stalled_no_progress` verdict, and the repaired convergence to the existing `error` phase.
- **Live incident facts:** the recorded completion sequence, the two BCB captures
  (`requestedPhase=error`, `committedPhase=error` then absent), the four committed phase
  writers, and the observation-capacity snapshot.
- **Inference:** the branch taken at the live second hold and the identity of the job held
  then are `LIVE_UNOBSERVABLE` (the background-owner correlation export is empty). The
  witness reconstructs the composition from production inputs instead of replaying the trace.
- **Unrepaired boundary:** a `delivery_rejected` verdict on a live session during a
  post-successor-run re-evaluation keeps its incumbent disposition (typed marker reason, no
  settlement). C08a asserts the invariant (no orphan active phase, no completion) rather than
  a phase, because this ACT does not change that path.
- **Operator-owned:** packaging, installation and live qualification.
