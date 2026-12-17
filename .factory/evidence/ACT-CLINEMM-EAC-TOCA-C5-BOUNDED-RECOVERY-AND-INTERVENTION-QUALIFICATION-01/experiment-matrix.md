# ACT-CLINEMM-EAC-TOCA-C5 — Experiment Matrix

Qualification subject: HEAD `c485651f9e54341f41c8116095b592883d078c48` / tree
`6916c54fb4133fb903fd599dab110869d5657d14`.
Entry: HEAD `b5aaed65878527a45645ffc21e5b3a4a1fa21f0a` / tree
`a661dbd2fcfdcec5a8d6e7a6387da132e26e2c75`.
Witness: `apps/vscode/src/sdk/__tests__/terminal-recovery-and-intervention-c5.probe.test.ts`.

## D05/K10 — bounded repeated-unavailable recovery (mandatory first result)

Actual seam: `SdkSessionEventCoordinator.reevaluateDeferredCompletionBarrier`
(driven by the real `done`-event `notifyAgentTurnDone` path and by explicit
reevaluations) → `enqueueCompletionContinuationIfHeld` → Elm
`Policy.classifyHeldSetProgress` + `Policy.decide` → `applyBlockedCompletionContinuationOutcome`.
Obligation authority: real `BackgroundNotifyCoordinator`; jobs: real
`CommandJobManager` subprocesses (bounded FIFO snapshot eviction); observation:
real `createCommandStatusTool(deferCanonicalObservationSettlement: true)` +
real `commitDeferredCanonicalObservations`.

Bound (frozen from source before measuring): counted unit = ADMITTED no-progress
continuation for an UNCHANGED sorted held-set snapshot within one
(sessionId, taskId, epoch) episode. Policy: Elm P2 `NoProgress` /
`PassiveAccumulation` → `FailClosed StalledNoProgress`. Bound = 1. Reset: held-set
contraction/membership shift or new epoch.

| Arm | Input / ordering | Expected | Observed | Result |
| --- | --- | --- | --- | --- |
| D05-A | Owned J (129-identity outstanding set) made unavailable through the real capacity-refusal + FIFO eviction path; provider always re-requests J | Policy bounds continuation, publishes actionable intervention, retains obligation, stops autonomous readmission | 1 enqueue attempt, 1 delivery; `observation_unavailable` (ok=false, no state/exitCode), settled 0; 2nd decision `stalled_no_progress` → 1 runtime-error incident (`completion-continuation-stalled`), 1 `error` phase write (`session-event-bcb-blocked-stalled-no-progress`), counters stalled=1 / blocked=1 / dedupePermitted=1; outstanding set unchanged (129); no `completed` | PASS |
| D05-B | Two duplicate observations + duplicate committed handoff for the same invocation; FOUR duplicate reevaluations | No extra entitlement; no duplicate intervention; no fabricated progress | Duplicate observes/commit settle 0; 1 enqueue attempt, 1 delivery; 1 incident, 1 error write; `stalledNoProgress=4`, `blockedOutcomeStalledNoProgress=1`; outstanding unchanged | PASS |
| D05-C | Positive control: eligible terminal job through the same BCB path | Legitimate settlement/progress; no false intervention; no authority revoked | observation `ok=true`, `state=exited`, `exitCode=0`, settles 1; outstanding emptied; deferred observations 0; next attempt commits `completed` once; zero runtime errors; 1 enqueue attempt | PASS |
| D05-D | Exact below/at/above-bound decisions + already-enqueued continuation drained after the intervention | Below/at/above decisions exact; no unauthorized successor; no false completion | 0→1 admitted; at bound stalls; 3 further reevaluations admit nothing; post-intervention drained continuation admits no successor (1 enqueue attempt, 1 delivery), 1 incident, 1 error write, 0 `completed`, obligation conserved | PASS |

Evidence class: REAL_PRODUCTION_SEAM (scripted provider transport — NOT live).
Substitutions: no model transport; Elm completion-authority provider returns the
incumbent AUTHORIZE decision; continuation sink returns `delivered` and records the
delivery; successor admission is the real `pending_prompt_submitted` event with
`runtimeControlKind: "completion_continuation_control"`;
`hasRunningBackgroundJobForOwner: () => false` (truthful — jobs are terminal).
Command: `./node_modules/.bin/vitest run --config vitest.config.ts src/sdk/__tests__/terminal-recovery-and-intervention-c5.probe.test.ts`
(exit 0, 5/5 incl. D07). Receipt: `receipt-c5-probes-vitest.log`.
Termination authority: production policy (Elm StalledNoProgress + marker-reason
idempotence). Watchdog `WATCHDOG_TICKS=120` / `flush(...,200)` is a test bound only.
No production source change (policy satisfies D05).


## K11 — recovery after genuine prior unavailability (F04)

NOT_EXECUTED. No witness executed in C5. Outstanding: (1) commit a real
`observation_unavailable` for owned J and record its recovery/authority identity;
(2) make legitimate evidence for J newly available through a supported
acquisition/restoration path (source correlation for the `terminal_fact_unretained`
loss class not yet established); (3) drive real reevaluation + committed
observation, exact settlement, loss-disposition cleanup, reset behaviour;
(4) negative controls. Reopen condition: identify the real supported
availability-change producer for the loss class and drive it through the real
committed-observation path.

## D08 — successor generation correlation

NOT_EXECUTED. The C1 Branch B witnesses were not re-executed in C5 and no new
cross-run composition witness was added. Reopen condition: admit a successor under
actual authority, deliver the predecessor result/callback late (duplicate and
reordered), assert exact owner/run/generation identities and no successor
revocation.

## Qualified / partial branches

| Witness | Input / ordering | Expected vs observed | Result |
| --- | --- | --- | --- |
| D07 / F03 (corrected) | ONE `command_status({ allOutstanding: true })` invocation over S = 129 outstanding (128 receipt-backed eligible + U unavailable) | Expected: one batch carrying both E and U; final set = S minus legitimately settled eligible identities; U remains; duplicate batch idempotent; foreign observer refused. Observed: 1 aggregate batch, 129 result entries with exact identities; eligible entries `ok=true`; U entry `observation_unavailable` (ok=false, no state); the eligible identities were settled by THAT invocation (receipt-backed path settles at the observation boundary — the commit handoff then settled 0); final outstanding set = [U]; duplicate commit 0; foreign observer (invoking session != resolved owner) refused with `allOutstanding refused`, set unchanged | PASS |
| D02-C / F02 | NOT_EXECUTED in C5 | C4 D02-C pass is preserved; the pending-handoff ordering (no obligation during the pressure window, eviction before/after reservation, delivery-before-attachment admissible order) was NOT re-executed | NOT_EXECUTED |
| D03 / F06 | NOT_EXECUTED in C5 | Accepted containment-precedence repair is preserved and regression-covered by the C4 probe suite (GREEN); the extended exact-PGID / containment-reason / complete-owner assertions were NOT added in C5 | NOT_EXECUTED |
| K12 default host authority | NOT_EXECUTED in C5 | C4 D06 connected-seam evidence (real AgentRuntime + reconstructed wiring, `legacyConsumeTerminalPolicy`) is preserved; actual host/runtime-builder default authority selection was NOT exercised in C5 | NOT_EXECUTED |

Prior D07 (C4, connected seam, sequential unavailable-then-eligible) is relabelled
`SEQUENTIAL_MIXED_ELIGIBILITY_PASS` — it is NOT the single-invocation mixed batch
above.

## Conservation and exact-subject gates

Subject `c485651f9e54341f41c8116095b592883d078c48` / tree
`6916c54fb4133fb903fd599dab110869d5657d14`.

| Gate | Result | Receipt |
| --- | --- | --- |
| C5 targeted probes (D05 A–D + D07) | 5/5 PASS, exit 0 | `receipt-c5-probes-vitest.log` |
| C2 probe (7), C3 probe (6), C4 pressure (6), C4 composition (3), eac10.w2 (5), ooa01 (4), bjcc03c2 (2), bjcc02 (8), chrj01 (12), eac-toca (2) | 55/55 PASS, exit 0, 10 files | `receipt-c5-conservation-vitest.log` |
| Extension typecheck (`apps/vscode: ./node_modules/.bin/tsc --noEmit`) | exit 0 | `receipt-c5-typecheck.log` |
| Repository hygiene (`bun run verify:repository-hygiene`) | PASS, exit 0, 18579 tracked paths | `receipt-c5-repo-hygiene.log` |
| Protected evidence (C1–C4 SHA-256SUMS) | all rows OK | §1 terminal-report.md |
| hbop01 baseline | NOT_RE_RUN in C5 (C4 reported 8 known baseline failures) | — |
| C1 Branch B 26/26 | NOT_RE_EXECUTED in C5 | — |
| C5 repair ablation | NOT_APPLICABLE (no C5 production repair) | — |
| C3 necessity ablation | NOT_EXECUTED (predecessor gap still absent) | — |

No production source change was made in C5; the C5 delta is tests + evidence only.
Substitutions for the targeted probes are those enumerated in the D05 section and
are not LIVE evidence.
