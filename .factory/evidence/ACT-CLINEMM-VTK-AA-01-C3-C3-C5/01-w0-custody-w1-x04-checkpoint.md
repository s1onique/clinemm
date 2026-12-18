# ACT-CLINEMM-VTK-AA-01-C3-C3-C5 — W0 custody + W1/X04 checkpoint (partial; C5-D6)

ACT_ID=ACT-CLINEMM-VTK-AA-01-C3-C3-C5
ENTRY_HEAD=8902f5ce34de937c9d7b84df2b061d402978d10b
ENTRY_TREE=c79ecbe27704078868cda5a09e965ec95fdce83c
BRANCH=main
TRACKED_TREE=clean at entry (git status --short empty); no rebase-merge/rebase-apply/MERGE_HEAD/CHERRY_PICK_HEAD
PROTECTED_STASHES=stash@{0} cb839fdfc7e47df720c924c98b9ec6a744b0226d "daf01-wip"; stash@{1} 7e501263a5a52a1793458e4d273ab29f9622461d "WIP on main: b2bf0c6c1 ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-02 ..." (preserved)
FROZEN_MODEL_SHA256=31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3 (verified unchanged; no model edit/reproof)

## Predecessor receipts verified
- C3-C3-C4-C1 evidence .factory/evidence/ACT-CLINEMM-VTK-AA-01-C3-C3-C4-C1/SHA-256SUMS: 12/12 OK
- C3-C3-C4 evidence .factory/evidence/ACT-CLINEMM-VTK-AA-01-C3-C3-C4/SHA-256SUMS: 16/16 OK
- C3-C3-C3-C1 evidence .factory/evidence/ACT-CLINEMM-VTK-AA-01-C3-C3-C3-C1/SHA-256SUMS: 15/15 OK
- Accepted subject commits e4d92d0d5 / 318c5b54 / 5c7aba76 are not direct ancestors of ENTRY_HEAD (rebased onto VTK-09 work); relevant AA production source paths
  (apps/vscode/src/sdk, apps/vscode/src/shared/storage, sdk/packages) show NO diff between e4d92d0d5 and ENTRY_HEAD other than two added VTK-09 witness test files.
  AA source bytes conserved across the rebase.
- Residual roster read: ACT-CLINEMM-VTK-AA-01-C3-C2/w2-p01-p16-matrix.md (P04 PARTIAL, P14 PARTIAL, P06 ABSTRACT_ONLY_EXCLUSION, A7 PARTIAL).

## Baseline suites (fresh, on ENTRY_HEAD)
- e01a executor witness: 25/25 PASS
- dedicated C4-C1 queue config (apps/vscode/vitest.config.aa01c3c3c4c1.ts): 8/8 PASS

## W1/X04 witness (NEW source test)
File: apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c5.execution-constraint-authority.host.test.ts
Run: cd apps/vscode && bun x vitest run src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c5.execution-constraint-authority.host.test.ts → 5/5 PASS

| Row | Observed (REAL_PRODUCTION_SEAM, NOT LIVE) |
| --- | --- |
| X04-1 | DEFAULT manual base + bound task ALL (`decisionHostAuths[0].mode===\"all\"`); `git diff --stat` policy = allow with `safeExecutionProfile` defined / matchedRuleSource `host_safe_git_diff` (plan requirement derived from actual command/profile); sanctioned plan-builder failure seam (buildExecutionPlanOverride: ()=>undefined) joined to real production resolveHostAuthorization closure + real coordinator/runtime => decision DENY source `execution_plan_invalid`, approved=false, no own pending (0 cline messages), ZERO SDK executor invocations, ordinary YES inert. |
| X04-2 | Same positive fixture, real production callback (`buildSdkControllerEvaluateCommandToolApproval`), valid plan built => allow source `host_mode_safe_only_rule`, matchedRuleSource `host_safe_git_diff`, no inherited ASK, exactly ONE executor invocation whose input === plan.transformedInput containing `--no-pager`, `core.fsmonitor=false`, `core.hooksPath=/dev/null`, `--no-ext-diff`, `--no-textconv`, `diff`, `--stat`; context.commandExecutionPlan.commands[0].profileSource `host_safe_git_diff_profile`; executionCapability undefined; mandatorySeatbeltExecution falsy. |
| X04-3a/3b | Persisted safe-only base (executeSafeCommands=true), no override; mixed input `["git diff --stat","mv aa01-no-such a"]` => genuine OrdinaryAsk (`kind:\"ask\"`, hasExecutionPlan=true retained). NO => 0 invocations. Bound YES => exactly ONE invocation with retained hardened plan (commands[0] contains `--no-ext-diff`, unchanged commands[1]); raw text never substituted. |
| X04-4 | ALL + seatbelt-experimental + model requires_approval hint + malformed cancel_command => absorbing DENY; no pending; ordinary YES inert; cancel + command executors 0 invocations. |

X04-1 evidence class: SANCTIONED-SEAM SUBSTITUTION for the planner failure ONLY (production callback does not expose buildExecutionPlanOverride); authority resolution, coordinator and runtime effects are production.

## Source delta (so far)
Commit 5b572b7cba2c1d60503c52d3a958f20a0d763d3f — test-only: NEW witness file above. No production source, proto, generated code or formal-model change.

## NOT ESTABLISHED (first blocker)
- W2/X14-1..X14-5 (path-fact construction, symlink/missing operand, builder-unavailable, A7 substitution pressure, async timing): NOT_ESTABLISHED — not yet implemented.
- W3/T01..T04 and C-MKTEMP MKT-1..MKT-3: NOT_ESTABLISHED — not yet implemented.
- W4/S01..S04 (typed obligation -> real CommandJobManager controlled-supervisor consumption, sandbox-unavailable/prepare-throw refusal) and P06 scope revalidation record: NOT_ESTABLISHED — not yet implemented.
- Mandatory source gates (verify:repository-hygiene, apps/vscode lint, tsc --noEmit, check-types): NOT RUN in this partial pass.
