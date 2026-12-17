# ACT-CLINEMM-EAC-TOCA-C5 — Bounded Recovery and Intervention Qualification

Date: 2026-12-17
Parent: EAC / TOCA causal execution authority and terminal observation recovery
Predecessor: C4 — D2 accepted (containment precedence repair accepted)

## 0. Status of this document

In progress. The mandatory first result (D05/K10) is EXECUTED and recorded in the
machine-readable decision block below. Remaining C5 sections (K11, D08, corrected
D07/D02-C/D03, K12, conservation gates) are appended as they execute.

## 1. Repository identity (W0)

- Root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm`
- Branch: `main`; no active merge/rebase/cherry-pick; working tree clean at entry.
- ENTRY_HEAD: `b5aaed65878527a45645ffc21e5b3a4a1fa21f0a`
- ENTRY_TREE: `a661dbd2fcfdcec5a8d6e7a6387da132e26e2c75`
- Protected stashes (untouched): `cb839fdfc7e47df720c924c98b9ec6a744b0226d` (stash@{0}),
  `7e501263a5a52a1793458e4d273ab29f9622461d` (stash@{1}).
- Accepted C4 anchors: `C4_SUBJECT_HEAD=1470090334b87516ae4ae701f97330d60190eb03` and
  `C4_EVIDENCE_HEAD=0b7719194f34efca1602e1ed02da8bae27f05cca` are NOT git objects in
  this checkout (`git cat-file` fails). Correspondence established by BLOB and
  EVIDENCE identity instead of invented ancestry:
  - the C4 source/test delta blobs are byte-identical at HEAD and at the C4 repair
    commit `55b8fecc8094921238a1d8195bddc894ce90b539`
    (`background-notify-coordinator.ts` = `6a1e69468b9d83a92f977b79cfdff4038964fc1b`;
    `terminal-disposition-pressure-c4.probe.test.ts` = `1e58930e9eee47592b168287724fc0d6145bbea7`;
    `terminal-disposition-recovery-c4.composition.probe.test.ts` = `8dc90e09c6fcb8df20c9e6fa5a44870eb2a37f33`);
    `git diff 55b8fecc8 HEAD` on those three paths is EMPTY.
  - C4 evidence bytes verify: every row of the C4 `SHA-256SUMS` is `OK`
    (and likewise C1, C2, C3 `SHA-256SUMS` rows are all `OK`).
  - The C4 evidence closure commit in this checkout is
    `dc27c0632ba6fdd4dc9914fd562d576bbabcd643` (tree `f60a427e9d8cbfecc7acb060c54d36715fdde53c`);
    its delta vs `55b8fecc8` is the C4 evidence directory only
    (`git diff --stat 55b8fecc8 dc27c0632 -- . ':!.factory'` is EMPTY).
  - Conclusion: integration is compatible via rebase/re-parenting; the C4 accepted
    repairs (successor generation fencing, truthful evidence-loss classification,
    `containment_failed` precedence) are present at HEAD.

## 2. W0 recon — real entry points

| Concern | path:symbol |
| --- | --- |
| BCB re-evaluation consumer | `apps/vscode/src/sdk/sdk-session-event-coordinator.ts:reevaluateDeferredCompletionBarrier` |
| Continuation admission | `apps/vscode/src/sdk/sdk-session-event-coordinator.ts:enqueueCompletionContinuationIfHeld` |
| Continuation policy kernel (Elm) | `apps/vscode/elm/completion-continuation-control/src/Policy.elm:decide` / `classifyHeldSetProgress` |
| Blocked-outcome publication / intervention | `apps/vscode/src/sdk/sdk-session-event-coordinator.ts:applyBlockedCompletionContinuationOutcome` |
| Deferred Q5 continuation consumer | `apps/vscode/src/sdk/sdk-session-event-coordinator.ts:reevaluateDeferredContinuation` |
| Controller re-drive | `apps/vscode/src/sdk/SdkController.ts:maybeReevaluateDeferredContinuation` |
| Outstanding-observation obligation authority | `apps/vscode/src/sdk/background-notify-coordinator.ts:unconsumedOwnedTerminalJobIdsForOwner` / `unconsumedTerminalCountForOwner` |
| Command observation commit boundary | `apps/vscode/src/sdk/command-status-tool.ts:createCommandStatusTool` (`deferCanonicalObservationSettlement: true`) + `BackgroundNotifyCoordinator.commitDeferredCanonicalObservations` |
| Smallest reusable incumbent fixture | `apps/vscode/src/sdk/__tests__/bcb-blocked-terminal-liveness01.bctl01.test.ts:makeHarness` (also `execution-authority-convergence-terminal-observation-continuation-authority.eac-toca.test.ts:makeHarness`) |

Existing recovery bound (discovered from source BEFORE measuring): the Elm
`Policy.classifyHeldSetProgress` classifies the sorted held-set snapshot pair; the
host persists `lastCompletionContinuationHeldSetSorted` at every admitted enqueue.
`NoProgress` (equal sorted sets) or `PassiveAccumulation` (strict superset) yields
`FailClosed StalledNoProgress` (Policy P2). Counted unit: an ADMITTED no-progress
continuation for an UNCHANGED held-set snapshot within one
(sessionId, taskId, epoch) continuation episode. Bound: ONE. Reset condition: a
contraction or membership shift of the held set (`ContractionOrMembershipShift`)
or a new epoch.


## 3. D05/K10 — actual repeated-unavailable recovery

Witness: `apps/vscode/src/sdk/__tests__/terminal-recovery-and-intervention-c5.probe.test.ts`
Receipt: `receipt-c5-d05-vitest.log` (exit 0, 4/4 tests pass, subject `b2b8b7db5`).

Real seams used: `CommandJobManager` subprocesses (bounded FIFO snapshot eviction),
`recordTerminalReceiptFromLifecycle`, `BackgroundNotifyCoordinator` obligations,
`createCommandStatusTool` + `commitDeferredCanonicalObservations`,
`SdkSessionEventCoordinator` with the real translator, real `TurnStateTracker`, the
real Elm continuation-control kernel and the real E3.1 deferred-completion-barrier
consult.

Substitutions (enumerated): scripted provider transport (no model); the Elm
completion-authority provider returns the incumbent AUTHORIZE decision; the
continuation sink records the accepted delivery and returns `delivered`; the
successor admission is the real `pending_prompt_submitted` event carrying the real
`runtimeControlKind: "completion_continuation_control"`; `hasRunningBackgroundJobForOwner`
is `false` because the measured jobs are terminal.

| Arm | Result | Observed |
| --- | --- | --- |
| D05-A | PASS | Below bound (0→1 admitted): ONE continuation delivered; provider observes `observation_unavailable` (ok=false, no state/exitCode), settled 0, 129-identity outstanding set conserved. At bound (unchanged held set): autonomous readmission stops; ONE intervention published (phase `error` writer `session-event-bcb-blocked-stalled-no-progress`; runtime-error incident `completion-continuation-stalled` with correlationId `sess|task|epoch`); counters `stalledNoProgress=1`, `blockedOutcomeStalledNoProgress=1`, `dedupePermitted=1`; no `completed` phase. |
| D05-B | PASS | Two duplicate observations + a duplicate committed handoff for the same invocation settle 0; FOUR duplicate reevaluations over the unchanged held set give no extra entitlement (1 enqueue attempt, 1 delivery), ONE intervention (`blockedOutcomeStalledNoProgress=1`), `stalledNoProgress=4`, obligation unchanged. |
| D05-C | PASS | Positive control: eligible job → real observation returns `ok=true`, `state=exited`, `exitCode=0`, settles exactly 1, outstanding empty, deferred observations 0; next completion attempt commits `completed` once; zero interventions; no unrelated authority revoked. |
| D05-D | PASS | Exact below/at/above-bound decisions: 0→1 admitted; at bound stalls; three further reevaluations admit nothing; the already-enqueued continuation drained AFTER the intervention admits no new successor (1 enqueue attempt, 1 delivery), publishes no duplicate intervention (1 incident, 1 error write), no `completed` phase, obligation conserved. |

Termination authority: the production policy itself (Elm held-set progress
`StalledNoProgress` + the marker-reason idempotence at
`applyBlockedCompletionContinuationOutcome`). The watchdog (`WATCHDOG_TICKS=120`
tick-drain bound, `flush(..., 200)`) is a test-execution bound only and did not
terminate any assertion above: every arm terminated from a production decision
(`deliveries` stopped growing and the `stalled_no_progress` incident/phase landed).

No production source change was made: the production policy satisfies D05.

## 4. Qualification subject, gates (W5)

Qualification subject: HEAD `c485651f9e54341f41c8116095b592883d078c48` / tree
`6916c54fb4133fb903fd599dab110869d5657d14` (C5 delta = witness test + receipts only;
no production source change in C5).

| Gate | Result | Receipt |
| --- | --- | --- |
| C5 probes (D05 A–D + D07) | 5/5 PASS, exit 0 | receipt-c5-probes-vitest.log |
| Incumbent conservation (C2/C3/C4 probes, eac10.w2, ooa01, bjcc03c2, bjcc02, chrj01, eac-toca) | 55/55 PASS, exit 0 | receipt-c5-conservation-vitest.log |
| Extension typecheck | exit 0 | receipt-c5-typecheck.log |
| Repository hygiene | PASS exit 0 (18579 tracked paths) | receipt-c5-repo-hygiene.log |

Absent predecessor/C5 obligations stated honestly: K11, D08, corrected D02-C,
extended D03 containment fields, K12 default host authority, C1 Branch B 26/26
re-run, hbop01 baseline re-run, C3 necessity ablation. D07 corrected mixed batch
EXECUTED PASS. No C5 production repair ⇒ no C5 repair ablation.

## 5. Machine-readable decision block

```
ACT_ID=ACT-CLINEMM-EAC-TOCA-C5-BOUNDED-RECOVERY-AND-INTERVENTION-QUALIFICATION-01
ENTRY_HEAD=b5aaed65878527a45645ffc21e5b3a4a1fa21f0a
ENTRY_TREE=a661dbd2fcfdcec5a8d6e7a6387da132e26e2c75
QUALIFICATION_SUBJECT_HEAD=c485651f9e54341f41c8116095b592883d078c48
QUALIFICATION_SUBJECT_TREE=6916c54fb4133fb903fd599dab110869d5657d14
FINAL_HEAD=a19721799d3b291b94b61248e2ce46df50944348
FINAL_TREE=e1f42e40bdd90940b8949efb6f94e2832c2c3a43
D05_K10=PASS (arms A-D executed GREEN on real BCB consumers; subject c485651f9)
D05_TERMINATION_AUTHORITY=Elm completion-continuation-control Policy.classifyHeldSetProgress + Policy.decide P2 (FailClosed StalledNoProgress); bound = 1 admitted no-progress continuation per unchanged held-set snapshot per (session,task,epoch) episode
D05_LEDGER_RECEIPT=TWL d05-k10-bounded-recovery item (attested) + receipt-c5-probes-vitest.log
K11=NOT_EXECUTED
D08=NOT_EXECUTED
D07_MIXED_BATCH=PASS (single allOutstanding invocation, 128 eligible + U, final set [U])
D02C_PENDING_HANDOFF=NOT_EXECUTED
D03_CONTAINMENT_FIELDS=NOT_EXECUTED
K12_DEFAULT_HOST_AUTHORITY=NOT_EXECUTED
CONSERVATION=PASS (55/55 incumbent + C2/C3/C4 probes, exit 0)
EXACT_SUBJECT_GATES=PASS (typecheck exit 0; repository hygiene PASS exit 0)
PROTECTED_EVIDENCE=VERIFIED (C1-C4 SHA-256SUMS all OK; stashes untouched)
HISTORICAL_RED_A=NOT_EXECUTED
HISTORICAL_CAUSALITY=UNESTABLISHED
FORMAL_COMPOSITION=DEFERRED (not in C5 scope)
CANONICAL_VTK=DEFERRED (not in C5 scope)
OPERATOR_DOGFOOD=NOT_AUTHORIZED
TERMINAL_DISPOSITION=D2 C5_RECOVERY_COMPOSITION_PARTIAL
PARENT_D1=NOT_CLOSED
REOPEN_CONDITION=K11, D08, corrected D02-C/D03, K12 default host authority and remaining predecessor ablations not executed
```
