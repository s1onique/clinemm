# HOBA-01 — Terminal disposition and operator handoff

## A. Disposition

```
ACT_ID=ACT-CLINEMM-HOST-OWNED-BACKGROUND-AWAIT-01
DISPOSITION=HOST_OWNED_BACKGROUND_AWAIT_SOURCE_QUALIFIED
```

Scope of this disposition: SOURCE qualification and repository delivery only.
`VSIX_BUILD=NOT_EXECUTED_OPERATOR_OWNED`,
`INSTALL_EXTENSION=NOT_EXECUTED`,
`LAUNCH_GUI_DOGFOOD=NOT_EXECUTED`,
`LIVE_QUALIFICATION=PENDING_OPERATOR`.
No live/autonomous claim is made.

## B. Identity

```
REPOSITORY          /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm
BRANCH              main
ENTRY_HEAD          74aeb405ff5de290a2a03df54c304227f14daf75
REPAIR_HEAD         9bb19d0cc5df04e8b8ec2f5bbf65cae8d65fc983
TESTED SUBJECT      9bb19d0cc5df04e8b8ec2f5bbf65cae8d65fc983
FINAL_WORKTREE      clean at REPAIR_HEAD (git status --porcelain=v1 empty)
PROTECTED_STASHES   2, untouched
```

The evidence directory was committed together with the tested subject, so the
tested source identity and the delivery identity are the same commit unless a
subsequent evidence-only commit is recorded below.

## B′. HOBA-01-C1 W0 — repository and ledger reconciliation

Recorded at the start of the corrective continuation, against the canonical
checkout (no live-checkout substitution):

```
HEAD                        60e6b1777  (== EXPECTED_ANCESTOR; merge-base --is-ancestor OK)
WORKTREE                    clean (git status --short empty)
PROTECTED_STASHES           2 present, untouched
  stash@{0} 2026-12-08 16:46  "On main: daf01-wip"                     cb839fdfc
  stash@{1} 2026-12-08 06:15  "WIP on main: b2bf0c6c1 ACT-…-CORRECTION-02"  7e501263a
LEDGER TRACKING             .leamas/ledger is tracked (git ls-files non-empty)
LEDGER WORKTREE             clean (git status --untracked-files=all .leamas empty)
```

The previously disclosed ledger-settlement delta is therefore **already
committed**; there is no outstanding ledger delta in the working tree, and no
unrelated tracked dirt was present. Nothing was stashed, cleaned or restored.

Evidence terminology corrected in `02`, `03`, `04`, `05`, `06` so that the
command-tool witnesses are labelled EXECUTED and the runtime boundaries are
labelled NOT_EXECUTED (see `05` `observation_boundary`).

## C. Root cause (executed)

`CommandJobManager.status({jobId, waitMs})` races the incumbent terminal
transition against a one-shot timer and ALWAYS resolves. On a running job whose
budget elapsed it resolves with `state: "running"`. Resolving the tool
invocation ends the tool phase, so the runtime admits another model request,
which is what lets the model re-issue the wait. Executable RED:
`HOBA01_RED_01` = 1 launch / 5 wait invocations / 4 wait-induced inference
admissions, terminal observed. Causal discriminator and ablation: see `02` and
`03` (`HOBA01_ABLATION` 4 → 0, defect restored when the repair is bypassed).

## D. Repair

Changed production files:

- `apps/vscode/src/sdk/command-job-manager.ts` — `AwaitTerminalCommandJobOptions`
  + `CommandJobManager.awaitTerminal()`, awaiting the incumbent per-job
  `terminalTransitionPromise` with at-most-once settlement and
  listener/timer cleanup on every path.
- `apps/vscode/src/sdk/command-status-tool.ts` — `awaitTerminal` input,
  validator (ambiguous combinations rejected), executor branch routing the
  awaited terminal observation through the unchanged receipt pipeline,
  schema exposure, guidance, and the tool timeout ceiling.

Not changed: command execution, deadlines, ownership, cancellation,
receipt authority, stagnation accounting, inference budgets.

## E. Measurement (matched)

Observation boundary: a test-local driver invoking the REAL `command_status`
tool backed by the REAL `CommandJobManager` and REAL detached subprocesses. The
production agent runtime, its inference admission, its provider dispatch and its
logical budget authority are **not** exercised by this evidence.

| Metric | Incumbent | Repaired | Observation boundary |
| --- | --- | --- | --- |
| Command launches | 1 | 1 | EXECUTED (command tool) |
| Await-related tool invocations | 5 | 1 | EXECUTED (command tool) |
| Scripted wait renewals | 4 | 0 | EXECUTED (command tool) |
| Runtime inference admissions | NOT_EXECUTED | NOT_EXECUTED | production runtime |
| Runtime provider dispatches | NOT_EXECUTED | NOT_EXECUTED | production runtime |
| Runtime logical budget debits | NOT_EXECUTED | NOT_EXECUTED | production runtime |
| Terminal result deliveries | 1 | 1 | EXECUTED (command tool) |
| Receipt consumption | conserved | conserved | structural (unchanged pipeline) |
| Outstanding invocation residue | 0 | 0 | EXECUTED (job table empty) |

Canonical terminology for this evidence:

```
EXISTING_COMMAND_TOOL_WITNESS=PASS
SCRIPTED_WAIT_RENEWALS_INCUMBENT=4
SCRIPTED_WAIT_RENEWALS_REPAIRED=0

RUNTIME_INFERENCE_ADMISSIONS=NOT_EXECUTED
RUNTIME_PROVIDER_DISPATCHES=NOT_EXECUTED
RUNTIME_LOGICAL_BUDGET_DEBITS=NOT_EXECUTED
```

Token/expense savings: `PROJECTED` only — no genuine provider usage was
measured. No financial claim is made.

## F. Acceptance matrix

See `04-qualification-results.md` (AC01–AC40 with PASS /
NOT_EXECUTED_WITH_SOURCE_JUSTIFICATION dispositions).

## G. Conservation

Command lifecycle authority, deadline authority, terminal receipt authority,
task ownership authority, operator stop authority, stagnation accounting and
inference budget authority are all unmodified and were not bypassed. Legacy
bounded-status behaviour, immediate snapshots and independent authorized work
are conserved (CONSERVE-01).

## H. Executable gates

```
bun x tsc --noEmit -p tsconfig.json            (apps/vscode)   TSC_EXIT=0
bun x vitest run --no-file-parallelism \\
  command-status-tool.terminal-await.hoba01.test.ts \\
  command-status-tool.terminal-inline-conservation.a2w0w1.test.ts \\
  command-status-tool.delegated-wait-authentication.a2.test.ts \\
  command-job-manager.async-observation-authority.aol01.test.ts
                                                Test Files 4 passed (4)  Tests 39 passed (39)
```

Pre-existing, NOT ACT-owned: `command-job-manager.test.ts` fails with
`spawn_failed` (18 failed / 2 passed) in this environment. Proven pre-existing
by re-running it with both production edits reverted to `ENTRY_HEAD`, which
produced the identical 18/2 result. No baseline allowance was added.

## I. Residue

- P0: none.
- P1: none.
- P2: several acceptance criteria (AC13/AC14/AC15/AC18–AC22/AC29–AC31/AC33) are
  recorded as `NOT_EXECUTED_WITH_SOURCE_JUSTIFICATION` rather than executed,
  because they belong to upstream authorities this ACT deliberately does not
  modify. This is documentation-level residue and does not block source
  qualification.
- The 15s/90s/180s/600s controlled-time duration matrix was not executed.

## K. HOBA-01-C1 corrective-continuation addendum

The disposition in §A is superseded for SOURCE qualification by this addendum.
It is retained above verbatim because it is the historical verdict of the
closed predecessor task, not a live claim.

Review outcome that this addendum answers: implementation direction ACCEPTED,
source qualification CORRECTION_REQUIRED (HOBA-F01 P0 evidence-boundary
mismatch; HOBA-F02 outer-timeout unqualified; HOBA-F03 authority conservation
incomplete; HOBA-F04 waiter cleanup overclaim; HOBA-F05 guidance producer
unverified).

Executed corrections (each with its own evidence document):

| Item | Correction | Evidence |
| --- | --- | --- |
| W0 | ancestry/stash/ledger reconciled; command-tool witnesses relabelled EXECUTED, runtime boundaries NOT_EXECUTED | §B′ and `05` `observation_boundary` |
| W1 | real runtime + real provider-dispatch + real logical-budget boundaries measured | `07` |
| W2 | authority composition (normal, operator stop, disposal, budget denial, repeated interruption) + await crossing the former 35 s ceiling | `08` |
| W3 | the SECOND model-facing producer of the repeated-bounded-wait advice located in `vscode-run-commands-tool.ts` and reconciled | `09` |
| W4 | gates re-run and machine-readable evidence re-bound to its observation boundaries | `04`, `05`, this section |

Gates re-run at the correction:

```
bun x tsc --noEmit -p tsconfig.json          TSC_RC=0
7-file sequential vitest gate                Test Files 7 passed (7)
                                             Tests 53 passed (53)
```

Disposition after correction:

```
HOST_OWNED_BACKGROUND_AWAIT_SOURCE_QUALIFIED
ACTUAL_RUNTIME_CONTINUATION_EXERCISED=true
ACTUAL_PROVIDER_DISPATCH_BOUNDARY_EXERCISED=true
ACTUAL_LOGICAL_BUDGET_AUTHORITY_EXERCISED=true
WAIT_RENEWAL_PROVIDER_DISPATCH_COUNT=0        (repaired; incumbent 5)
WAIT_RENEWAL_LOGICAL_BUDGET_DEBIT_COUNT=0     (repaired; incumbent 5)
OUTER_TIMEOUT_BOUNDARY_CONSERVED=true
OPERATOR_STOP_AUTHORITY_CONSERVED=true
SESSION_EPOCH_AUTHORITY_CONSERVED=true
BUDGET_DENIAL_PRESERVED=true
PRODUCTION_GUIDANCE_CONSISTENT=true
NEW_KERNEL_TRANSITIONS=0
NEW_SCHEDULERS=0
AUTONOMOUS_MODEL_ADHERENCE=NOT_MEASURED
VSIX_BUILD=NOT_EXECUTED_OPERATOR_OWNED
LIVE_QUALIFICATION=PENDING_OPERATOR
```

Unqualified by design (recorded, never promoted): AC14 terminal eviction under
await, AC18 foreign-owner rejection, AC21 task restart, AC29 delegated-wait
productivity, AC30 stagnation accounting, AC31 completion refusal, AC33 turn
transition. Their authorities are unmodified; their composition with the
suspension is not exercised.



Build and install the VSIX from `9bb19d0cc5df04e8b8ec2f5bbf65cae8d65fc983`
(operator-owned), then using the normal dogfood profile and the incumbent
DeepSeek configuration:

1. Start a deterministic background command lasting ~3 minutes.
2. Give the agent a task whose completion depends on that command.
3. Allow the model to select `command_status` with `awaitTerminal: true`
   autonomously.
4. Observe the task while the command runs; capture terminal continuation and
   receipt consumption.
5. Repeat with operator cancellation during the await.

The live capture must establish:

```
AUTONOMOUS_TERMINAL_AWAIT_SELECTION=PASS
WAIT_RENEWAL_PROVIDER_DISPATCH_COUNT=0
WAIT_RENEWAL_LOGICAL_BUDGET_DEBIT_COUNT=0
COMMAND_RELAUNCH_COUNT=0
TERMINAL_RESULT_DELIVERY=PASS
OPERATOR_CANCELLATION=PASS
PREMATURE_YOUR_TURN=false
UNAUTHORIZED_TASK_COMPLETION=false
```

Bind the live evidence to the VSIX source HEAD, version, byte size, SHA-256 and
installed extension identity. Only then may the successor live qualification
issue `HOST_OWNED_BACKGROUND_AWAIT_LIVE_QUALIFIED`.
