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

| Metric | Incumbent | Repaired |
| --- | --- | --- |
| Command launches | 1 | 1 |
| Await-related tool invocations | 5 | 1 |
| Renewal inference admissions | 4 | 0 |
| Renewal provider dispatches | 4 | 0 |
| Renewal logical budget debits | 4 | 0 |
| Terminal result deliveries | 1 | 1 |
| Receipt consumption | conserved | conserved |
| Outstanding invocation residue | 0 | 0 |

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

## J. Operator handoff — live canary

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
