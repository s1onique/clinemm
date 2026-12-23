# Source / caller anchor map

Subject: `clinemm-fourth` @ `ebe57fddce198e60c08cd12a03653c683419c164` /
tree `e6fb7a85fe5b7219fedf6afc14509d65b913e601`. All anchors are `path:line` at that
subject. No anchor was executed in this ACT; "caller" means a traced production
consumer in source.

## BWA — background work / managed command jobs

| Fact | Anchor |
| --- | --- |
| Join decision policy (pure): `isStructuredJoinAdmitted`, `resolveStructuredJoinDisposition` | `apps/vscode/src/sdk/structured-command-join-policy.ts:58,77` |
| Real production caller (guard + disposition) in `createVscodeShellExecutor` | `apps/vscode/src/sdk/vscode-run-commands-tool.ts:1404,1445` |
| Job-scoped cancellation controller | `apps/vscode/src/core/controller/task/cancelBackgroundCommand.ts:16` |
| Liveness / containment / terminal-observation authority records | `apps/vscode/src/sdk/background-job-liveness-authority.ts` (exports :130-:839) |
| Owner correlation / failure / notify coordinator | `apps/vscode/src/sdk/background-owner-correlation.ts`, `background-failure.ts`, `background-notify-coordinator.ts` |
| Correspondence witness consuming the real policy | `apps/vscode/src/sdk/__tests__/structured-command-join01.bwa02c2.correspondence.test.ts:36-71` |
| Prior executed evidence | `.factory/evidence/ACT-CLINEMM-VTK-BWA-02*`, `ACT-CLINEMM-HOST-OWNED-JOB-OBSERVATION-01` |

Unresolved edge: join is single-job, foreground; there is no multi-job join.

## TWL — committed decomposition, readiness, admission, verification

| Fact | Anchor |
| --- | --- |
| Coordinator (production ledger service) | `apps/vscode/src/sdk/task-work-ledger/coordinator.ts` (3800 lines) |
| Committed decomposition projection (nodes, `parent_child`/`dependency` edges, unresolved refs) | `.../committed-decomposition.ts:215,521,782-798` |
| Allocation advisory (recommendations only; `USE_DEFAULT` abstention) | `.../allocation-advisory.ts:70-101,396` |
| Pre-tool admission composition; production callers | `.../before-tool-admission.ts`; `apps/vscode/src/sdk/cline-session-factory.ts:96`, `.../sdk-session-config-builder.ts:14` |
| Dispatch attribution (owner classification owned/ownerless/unattributed) | `.../dispatch-attribution.ts:47,188`; runtime `.../dispatch-attribution-runtime.ts:350,470` |
| Host verification (condition grammar, invalid-settlement finder, contract verify) | `.../host-verification.ts:652,697,810` |
| Committed-subject qualification | `.../committed-subject-qualification.ts` |
| Durable snapshot store (sidecar) | `.../snapshot-store.ts:157` |
| Progress projection / terminal telemetry | `.../progress-projection.ts:125`; `.../terminal-telemetry-projection.ts` |
| Elm kernel: eligibility refusal, blocker/dependency refusal on `select_item`, single active item (`DuplicateActiveExecution`), dependency satisfaction, cycle/self-dependency rejection | `apps/vscode/elm/task-work-ledger/src/Transition.elm:509,1150,1167,1204`; `Domain.elm:1174-1175,1578` |
| Prior executed evidence | `.factory/evidence/ACT-CLINEMM-TWL-ASSURANCE-AND-EVIDENCE-INTENT-01/` (00..11 receipts), `ACT-CLINEMM-TWL-EXECUTION-CONTINUITY-01`, `committed-decomposition.test.ts`, `task-work-ledger.*` suites |

Unresolved edge: readiness/admission is per ledger and per session; no cross-ledger
or cross-worker readiness exists (and none is claimed).

## Subagent / delegation (embedded SDK, `@cline/core` = `sdk/packages/core`)

| Fact | Anchor |
| --- | --- |
| `spawn_agent`: `executionMode:"parallel"`, `{systemPrompt,task}`, abort propagation, 300 s timeout | `sdk/packages/core/src/extensions/tools/team/spawn-agent-tool.ts:117-204,122,137` |
| Per-agent configured tool (`use_subagent_*`), parallel | `.../team/configured-agent-tool.ts:152`; `apps/vscode/src/core/task/tools/subagent/SubagentToolName.ts:27`; `.../AgentConfigLoader.ts:157`; loaded `apps/vscode/src/core/storage/StateManager.ts:129` |
| Team task tools + cancel | `.../team/team-tools.ts:497,565` |
| Team parallel execution | `.../team/multi-agent.ts:394` (`Promise.all`) |
| Parallel tool threshold (`maxParallelToolCalls>=2`) | `sdk/packages/core/src/runtime/config/agent-runtime-config-builder.ts:270-279` |
| Concurrency witness | `.../team/spawn-agent-concurrency.test.ts:29` (PRIOR_EXECUTED_EVIDENCE, not re-run) |
| Child session lineage rows (no depth) | `sdk/packages/core/src/session/team/team-child-session-manager.ts`; `ACT-CLINEMM-DHP-03-06-SUBAGENT-DELEGATION-DEPTH-LINEAGE-CONSERVATION-01/README.md` (D2) |
| Extension consumption / UI visibility | `apps/vscode/src/sdk/message-translator.ts:1817,2148-2170,2244-2280,2358-2420` |
| Workspace dependency | `apps/vscode/package.json:794` (`@cline/core: workspace:*`) |

Unresolved edge: whether a dogfood profile exposes `spawn_agent` to the model was
NOT verified live (`LIVE_UNOBSERVABLE` here); only tool definition, wiring and
witnesses were read.

## Workspace / worktree

| Fact | Anchor |
| --- | --- |
| Controller handlers (create/merge/list/switch/delete/defaults/include/checkout/track) | `apps/vscode/src/core/controller/worktree/*.ts`; registered `apps/vscode/src/generated/hosts/vscode/protobus-services.ts:489-495` |
| Git helper | `apps/vscode/src/utils/git-worktree.ts` |
| Merge semantics: refuses dirty src/target; `diff --name-only --diff-filter=U`; abort on conflict; returns `conflictingFiles` | `apps/vscode/src/core/controller/worktree/mergeWorktree.ts:16-140` |
| UI surface | `apps/vscode/webview-ui/src/components/worktrees/WorktreesView.tsx`, `CreateWorktreeModal.tsx` |
| CLI `--worktree` | `apps/cli/src/main.ts:823,843`; `apps/cli/src/utils/worktree.ts:128` (`git worktree add --detach`) |
| No task-execution binding | no `worktree` reference in `apps/vscode/src/core/task/**` or `apps/vscode/src/sdk/SdkController.ts`; SDK refs limited to `services/workspace/workspace-manifest.ts`, `services/cloud-handoff/git-preparation.ts`, `session/checkpoint-restore.ts`, `session/session-versioning-service.ts` |

## External comparison (observed 2026-12-23, documentation only)

- Taskplane — `https://github.com/HenryLach/taskplane`, default branch `main`,
  1,958 commits, MIT, 223 stars / 15 forks / 36 issues / 10 PRs. Latest commit SHA
  not exposed on the rendered page (UNAVAILABLE_FROM_TRACE). Claims (README_CLAIM):
  git worktree per lane, dependency-aware wave scheduling, PROMPT.md/STATUS.md
  packets, cross-model reviewer, merge agent into `orch` branch, checkpoint
  discipline, dashboard, supervisor agent.
- DSH TaskSwarm — `https://github.com/february2015/dsh-taskswarm`, default branch
  `master`, 90 commits, MIT, 3 stars / 0 forks. `https://dsh.fish/a/dsh-taskswarm`
  reports "Indexed at commit 032e2c9", "Updated 2 months ago". Claims (README_CLAIM):
  waves/lanes, per-lane worktree isolation, task packets, independent reviewer
  PASS/REVISE, merger agent, durable batch state + crash recovery, mailbox,
  dashboard; explicitly contrasts DSH native subagents ("shared workspace (writes
  collide)", "quality gate none", "resumability gone"). Declared a native port of
  Taskplane.
- Prior frozen comparison substrate reused (not repeated):
  `factory/inventories/harness-parity/dsh/` (pins/semantic snapshots),
  `.factory/evidence/ACT-CLINEMM-HAR-01-DSH-STATIC-ARCHITECTURAL-RECON-01/`,
  `ACT-CLINEMM-DHP-03-06-.../`, `ACT-CLINEMM-DHP-04-.../deferred-backlog.md`.

