# ACT-CLINEMM-EXECUTION-AUTHORITY-CONVERGENCE-02 (EAC-02)

**Blocked-Terminal Settlement Authority Causal Discriminator**
Epic: EPIC-CLINEMM-EXECUTION-AUTHORITY-CONVERGENCE-01
Type: reproduction, falsification and causal qualification
Production semantic delta: **ZERO**

```text
ACT_ID=ACT-CLINEMM-EXECUTION-AUTHORITY-CONVERGENCE-02
ENTRY_HEAD=18d92d178861bacbf1d82437bdb4a978a4360733
SUBJECT_HEAD=18d92d178861bacbf1d82437bdb4a978a4360733
FINAL_HEAD=<see "Repository identity" below>

DISPOSITION=D1_HALT_RED_NOT_REPRODUCED

PHASE_RUN_SETTLEMENT_RELATION=INDEPENDENT_CHAINS
EPISODE_TRANSITION_REACHABLE=YES (executable: X01)
SUPPRESSION_CONTROLS_TERMINAL_SETTLEMENT=NO (publication only)

BASELINE_TESTS=2 files / 17 tests passed (BCTL01 13, BCTL01-C1 4)
CURRENT_HEAD_RED=NONE
RED_FAILURE_CLASS=NONE_REPRODUCIBLE
CAUSAL_DISCRIMINATOR=NOT_APPLICABLE (no RED; R02-vs-R03 pair executed anyway as falsifier)
ISOLATED_REMOVAL_WITNESS=NOT_APPLICABLE (no suppression to remove)
HISTORICAL_ABLATION=NOT_EXECUTED (no RED; would only restate a historical repair)

INCUMBENT_BCTL_CONSERVED=YES
LATE_VERDICT_FENCE_CONSERVED=YES
SAME_EPISODE_SUPPRESSION_CONSERVED=YES
LEGITIMATE_CONTINUATION_CONSERVED=YES
OPERATOR_STOP_CONSERVED=YES

PRODUCTION_SEMANTIC_DELTA=ZERO
LIVE_QUALIFICATION=NOT_EXECUTED

AUTHORITY_EXPECTED_TO_REMAIN=ALL INCUMBENT AUTHORITIES (Elm continuation-control verdict, BCTL01 terminal writer, BCTL01-C1 ownership fence, same-episode publication suppression)
AUTHORITY_EXPECTED_TO_DISAPPEAR=NONE
ELM_EXTENSION_JUSTIFIED=NO
NEW_KERNEL_JUSTIFIED=NO

EAC03_AUTHORIZED=NO
RECOMMENDED_SUCCESSOR=NONE (close EPIC-CLINEMM-EXECUTION-AUTHORITY-CONVERGENCE-01 with architecture A)
EPIC_CLOSURE_RECOMMENDED=YES

PROTECTED_STASHES_PRESERVED=YES (stash@{0} daf01-wip, stash@{1} WIP on b2bf0c6c1)
WORKTREE_CLEAN=YES (after the terminal commit)
OUTSTANDING_LEDGER_OBLIGATIONS=EPIC-CLINEMM-FACTORY-INFRASTRUCTURE/FWL-AUTHORITATIVE-CUTOVER-APPROVAL-V2 (pre-existing, out of scope; not touched)
```

## W0 — Baseline

`ENTRY_HEAD` equals the EAC-01 delivery `18d92d178861bacbf1d82437bdb4a978a4360733`;
the tracked worktree was clean and both protected stashes were present. The
EAC-01 delivery is therefore the immediate ancestor, and no intervening commit
invalidated the C-1 subject. Baseline executed with the incumbent runner
(`bun 1.4.4` → `vitest 4.1.10`, `apps/vscode/vitest.config.ts`):

| Suite | Result |
| --- | --- |
| `bcb-blocked-terminal-liveness01.bctl01.test.ts` | 13 passed |
| `bcb-blocked-terminal-liveness01-c1.delayed-verdict-ownership.test.ts` | 4 passed |
| **total** | **2 files / 17 tests passed** |

## W1 — Two settlement domains are INDEPENDENT_CHAINS

**Domain P — phase terminal settlement.**
`pickContinuationDirectiveForPublication` (real Elm continuation-control kernel)
inside `enqueueCompletionContinuationIfHeld` produces the verdict
→ `SdkSessionEventCoordinator.applyBlockedCompletionContinuationOutcome`
(`sdk-session-event-coordinator.ts:4527`)
→ identity guards `4641-4696` → BCTL01-C1 ownership fence `4725-4737`
→ same-reason idempotence `4752` → marker reason stamp `4764-4767`
→ counters `4775-4787` → telemetry incident `4802-4836`
→ terminal writer `setTurnPhase("error", undefined,
"session-event-bcb-blocked-stalled-no-progress")` at `4876-4878`
→ committed phase in `TurnStateTracker`.

**Domain S — run settlement record.**
`recordExecutionStagnationSettlement` at the runtime's stagnation TERMINAL
decision, `cline-session-factory.ts:2130-2147`, keyed `(sessionId, runId)`;
consumed read-only by `readExecutionStagnationSettlement` in `withSettlement`
for the terminal telemetry report (`session-host.ts:1619-1642`); cleared at
`session-host.ts:2109` and `3241`.

The two chains share no function, no state and no decision boundary: Domain S is
decided at the tool-continuation stagnation seam, Domain P at the
completion-continuation/BCB seam. **Domain S is removed from the C-1 causal
hypothesis; no consolidation of the two domains is proposed.**

## W2 — The suppression contract, bound to source

- **Episode identity** = the `deferredCompletionBarrier` marker triple
  `(sessionId, taskId, epoch)`; the epoch originates from
  `messageTranslatorState.getMinter().epoch` (`5923`, `6246`).
- **Preserved reason established** at the helper stamp (`4764-4767`) and at BCB
  re-registration (`6043-6051`), where
  `preservedReason = previous.reason` **only if** sessionId, taskId and epoch
  all match the current obligation.
- **Cleared** by reevaluation identity/epoch clearance (`2847`, `2880`, `2909`,
  `2939`), by the deferred commit (`3482`), and by re-registrations that omit it
  after an Elm HOLD or a containment revalidation (`3510`, `3541`).
- **Consumers**: computed once (`6249-6251`), consumed **exactly once**
  (`6291`). It gates the `fail_closed(observation_unavailable)` publication and
  its writer-identity `error` write (`6292-6326`) — publication only.
- **BCTL terminal writer bypasses it**: `4876-4878` is outside the predicate's
  scope, and neither stalled call site (`3214` fire-and-forget, `3764` awaited)
  is inside it.
- **Stale preserved reason**: `UNREACHABLE_FROM_PRODUCTION`. Preservation
  requires an identical triple and the helper refuses whenever
  `marker.epoch !== captured.enqueueEpoch` (`4680-4682`), so episode N+1 (epoch
  bump) cannot inherit episode N's `observation_unavailable`.

## W3 — Current-HEAD RED campaign: HALT_RED_NOT_REPRODUCED

Witness (new, committed):
`apps/vscode/src/sdk/__tests__/execution-authority-convergence02.eac02.blocked-terminal-discriminator.test.ts`
— extends the incumbent BCTL fixture pattern; drives the real
`handleSessionEvent`, the real BCB registration/preserved-reason path, the real
`reevaluateDeferredCompletionBarrier`, the real Elm directive, the real
`applyBlockedCompletionContinuationOutcome` and the real `TurnStateTracker`.
Executed: **1 file / 7 tests passed**. Committed transitions are counted by
CHANGE of the committed `(phase, writerId)` pair — never by writer calls.

| ID | Scenario | Observed committed outcome | Verdict |
| --- | --- | --- | --- |
| R01 | Same-episode repeated `observation_unavailable` | `error`; replay commits **0** extra transitions, **0** extra writer calls | correct idempotence |
| R02 | Current owned stalled verdict **with** prior preserved reason | prior reason `observation_unavailable` at epoch 0; current verdict accepted; settled `error` at `session-event-bcb-blocked-stalled-no-progress`; transitions `[streaming/session-event-pending-prompt-submitted, error/session-event-bcb-blocked-stalled-no-progress]` | **NOT suppressed** |
| R03 | Equivalent current stalled verdict **without** prior reason | settled `error` at the same writer; transitions `[streaming/…pending-prompt-submitted, resumable/session-event-bcb-hold-resumable, error/session-event-bcb-blocked-stalled-no-progress]` | identical to R02 |
| R04 | Delayed verdict after ownership supersession | operator cancel `resumable`/`controller-cancel-task` preserved; fence refused the verdict; **0** new transitions | stale verdict rejected |
| R05 | Legitimate continuation after episode resolution | `completed` under `session-event-turn-complete-completed` | continuation conserved |
| R06 | Duplicate delivery of consumed terminal verdict | **0** extra transitions, writer calls or incidents | no conflicting effect |
| X01 | Cross-episode discriminator (epoch bump) | new marker at epoch 1; its `observation_unavailable` independently produced by its own guard (`blockedOutcomeObservationUnavailable`=2) | no carry-over |

**RED definition applied strictly.** No reachable current verdict produced an
incorrect authoritative outcome: no active phase was left without a permitted
continuation, no prior episode suppressed a required current settlement, no
duplicate created an additional conflicting terminal effect, no stale verdict
overrode a newer owner, and no legitimate continuation was lost. An unchanged
valid phase and a duplicate that commits nothing were *not* counted as failures.
No incumbent repair was disabled.

**R02 vs R03 is the falsification pair**: every condition is held constant
(same current stalled verdict, same identity, same held set, same capability,
same Elm authority, same terminal writer); only the prior-preserved-reason
condition differs, and the authoritative outcome is identical. The suspected
condition therefore has no causal influence — **H1 is falsified, not repaired.**

## W4 / W5 — NOT_APPLICABLE

W4 (causal discriminator over H1–H6) and W5 (necessity/removal discriminator)
are conditional on a genuine current-HEAD RED. No RED exists, so neither was
executed: no production perturbation, no diagnostic option, no mutable global,
no alternate authority and no permanent test-only runtime branch was introduced.
The optional historical ablation of the BCTL writer was **not** executed — it
could only restate a historical repair and cannot establish current redundancy.

## W6 — Focused conservation (actual executed outcomes)

Executed under the incumbent default config unless stated otherwise.

| Group | Files | Tests | Result |
| --- | --- | --- | --- |
| BCTL01 + BCTL01-C1 + EAC-02 + BCAPT01 + HBRC01 | 5 | 63 | 62 passed, 1 failed (pre-existing) |
| BOCR01 (alone) | 1 | 7 | 6 passed, 1 failed (pre-existing) |
| `vitest.config.atwr01.ts` | 1 | 19 | 19 passed |
| `vitest.config.b2po01.ts` | 2 | 9 | 9 passed, 10 unhandled errors, exit 1 (pre-existing) |

**Pre-existing failures, classified, NOT introduced by this ACT.** My only
source delta is one new test file that nothing else imports. Containment
experiment: with that file temporarily moved out of the tree, the failures
reproduce identically — `BOCR01-04` (`expected 'resolved' to be 'no_marker'`) and
`BCAPT-CMD.2.1`, 2 files / 33 tests / 2 failed / 31 passed; and
`vitest.config.b2po01.ts` still reports 2 files / 9 tests passed / 10 unhandled
errors / exit 1 (origin
`sdk/packages/core/src/runtime/turn-queue/pending-prompt-service.ts:547`).
They are outside the C-1 subject and were left untouched.

Conservation established: current owned terminal verdict settlement (R02/R03,
BCTL01 C01), late/stale verdict rejection (R04, BCTL01-C1 DV-01…DV-04),
same-episode publication suppression (R01, R06, BCAPT-05.1), legitimate
continuation (R05, BCTL01 C10), operator stop (R04, BCTL01 C11), background
terminal observation consumption (BCAPT01; ATWR01 19/19). Because W3 did not
reproduce a defect, these are **incumbent conservation witnesses, not
qualification of a repair.**

## W7 — Disposition: D1

```text
HALT_RED_NOT_REPRODUCED
```

Actions taken: the passing discriminator is preserved (see the committed
witness); C-1 is recorded as **NOT_REPRODUCED**; closure of the consolidation
epic with architecture A is recommended; **EAC-03 is not authorized.**

## W8 — Delivery

- Production semantic delta: **ZERO** (one new test file + this evidence
  document; no production source touched, no kernel added or extended, no
  permanent diagnostic surface).
- No intentionally failing default-suite test was added; the new witness passes.
- No persistent ablation, no protected-stash change, no VSIX work, no Leamas
  repair, no unrelated historical gate regeneration.
- Terminal hygiene gate: `git status --short` clean after the terminal commit.

## What changed our architectural understanding

C-1 assumed that an episode-scoped publication predicate could act as a
competing terminal-settlement authority because the marker's reason might be
"pinned by the previous obligation episode". Executable discrimination shows the
two halves of that premise are both false in production: the predicate gates
**publication only** (its single consumer wraps the
`observation_unavailable` writer), and the preserved reason cannot cross an
episode boundary at all because preservation requires an identical identity
triple while the helper refuses a mismatched epoch. The
`stalled_no_progress` terminal writer is reached outside that scope, so a current
owned stalled verdict settles even when the marker already preserves
`observation_unavailable`. The epic's remaining premises (C-2, C-3) were not
reopened, and no new authority was introduced merely because the epic
anticipated one.


