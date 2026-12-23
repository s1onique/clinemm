# ACT-CLINEMM-HAA-07-00-STRUCTURED-DELEGATION-ARCHITECTURAL-RECON-01

Class: architectural reconnaissance (read-only). Production delta: **NONE**.
Date of execution: 2026-12-23.

Terminal disposition: **D1 HAA07_RECON_COMPLETE_BOUNDED_SUCCESSOR_RECOMMENDED**
(one next ACT proposed: a benign sequential-vs-concurrent baseline *measurement*;
no implementation plan, no HAA-07 registration, no epic created).

## 1. Custody

| Fact | Observed value |
| --- | --- |
| ACTUAL_REPOSITORY_ROOT (bound subject) | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` |
| ORIGIN | `git@github.com:s1onique/clinemm.git` (normalized `s1onique/clinemm`) |
| ENTRY branch / HEAD / TREE | `main` / `ebe57fddce198e60c08cd12a03653c683419c164` / `e6fb7a85fe5b7219fedf6afc14509d65b913e601` |
| ENTRY porcelain | tracked/staged CLEAN; `## main...origin/main` `+1 -0`; 2 untracked DHP-04 gate logs preserved untouched |
| In-progress git operation | none (`MERGE_HEAD`/`REBASE_HEAD`/`CHERRY_PICK_HEAD`/`rebase-merge`/`rebase-apply` absent) |
| Stash / worktrees | `stash@{0}: On main: SEP01-baseline-vscode` untouched; single worktree of this clone; 4 foreign prunable `/private/tmp/*` worktrees untouched |
| EXIT branch / HEAD / TREE | identical to ENTRY (no tracked, staged, branch, stash or worktree mutation performed) |
| HAA-07 registration | ABSENT: `git grep -il 'HAA-07'` returns nothing at both `clinemm-fourth` and `clinemm-review` |
| Sandbox workspace | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review` (HEAD `0fa1b3f8c`, sibling checkout diverged from `clinemm-fourth` after common commit `5208c6b50`) |
| Evidence write authority | `clinemm-fourth` is READ-ONLY in this sandbox (`mkdir` -> `Operation not permitted`); this ACT's evidence is therefore written as UNTRACKED files under the sibling checkout's private convention `clinemm-review/.factory/evidence/<ACT_ID>/`. No tracked delta anywhere. |

The two checkouts diverge: `clinemm-review` carries `5e8c55ef0` + `0fa1b3f8c`
(AA-05-22-C1) and `clinemm-fourth` carries `ebe57fddc` (DHP-04, evidence-only).
All conclusions below bind to the `clinemm-fourth` ENTRY subject; the named seams
were read from that checkout.

## 2. What exists today (structural + real production seam)

Detailed anchors: `source-anchors.md`. Matrix: `capability-matrix.md`.

**BWA / background work** — real production seam, exercised witnesses exist.
Managed commands get a host job identity; `vscode-run-commands-tool.ts:1404/1445`
consumes the extracted `structured-command-join-policy.ts:58/77` decide-path;
cancellation is job-scoped (`cancelBackgroundCommand.ts:16`); liveness/ownership/
terminal-observation diagnostics live in `background-job-liveness-authority.ts`.
Prior executed evidence: `ACT-CLINEMM-VTK-BWA-02*`,
`ACT-CLINEMM-HOST-OWNED-JOB-OBSERVATION-01`.

**TWL** — real production seam, exercised ledger tests. Committed decomposition
carries dependency edges (`committed-decomposition.ts:215,521,782-798`); the
compiled Elm kernel refuses `select_item` on unresolved dependency/blocker
(`Transition.elm:509,1150`) and allows exactly ONE active item per ledger
(`activeItemId`, `DuplicateActiveExecution` `Transition.elm:1167`), i.e. TWL is
**per-ledger sequential by design**. Allocation advisory is advisory only
(`allocation-advisory.ts:396`); admission is composed before tools
(`before-tool-admission.ts` <- `cline-session-factory.ts:96`,
`sdk-session-config-builder.ts:14`); host verification is machine-condition
bound (`host-verification.ts:652,697,810`); durable snapshot:
`snapshot-store.ts:157`.

**Subagent / delegation** — real production seam in the embedded SDK
(`sdk/packages/core`, workspace dep `@cline/core`). `spawn_agent`
(`spawn-agent-tool.ts:122`) declares `executionMode: "parallel"`, takes a bounded
`{systemPrompt, task}` packet, returns `{text, iterations, finishReason, usage}`,
propagates parent abort (`:137`), 300 s timeout. `use_subagent_*` per-agent tools
exist (`SubagentToolName.ts:27` + `AgentConfigLoader.ts:157`). Team tools expose
`team_run_task`/`team_cancel_run` (`team-tools.ts:497,565`). Concurrency is real
(`maxParallelToolCalls` -> `agent-runtime-config-builder.ts:270-279`; witness
`spawn-agent-concurrency.test.ts:29` asserts peak concurrency). Parent/child
lineage is persisted as subsession rows (`team-child-session-manager.ts`, per
DHP-03-06 evidence). The extension renders subagent status and usage
(`message-translator.ts:1817,2148-2420`).

**Workspace / worktree** — user-facing Git abstraction only. `createWorktree`/
`mergeWorktree`/`listWorktrees` controller handlers + `WorktreesView.tsx`, and
CLI `--worktree` (`apps/cli/src/main.ts:823` -> `utils/worktree.ts:128`
`git worktree add --detach`). **No task-execution binding**: no worktree reference
in `apps/vscode/src/core/task/**` or `SdkController.ts`; SDK worktree references
are cloud-handoff/checkpoint/session-versioning only. A delegated worker therefore
runs in the *parent's* working directory.

## 3. The single confirmed gap that survives

1. **Isolation is not bound to delegated execution.** Concurrent `spawn_agent`
   workers (or two parallel sessions) share one working tree, one git index and
   one build/test output tree. Nothing in production prevents two workers from
   mutating the same files or running the repository gates concurrently.
   `NOT_SUPPORTED_IN_EXERCISED_SEAM` for the *delegation* seam; worktrees exist
   only as operator-driven Git helpers.
2. **No readiness coordination across delegated workers.** TWL readiness is
   enforced inside one ledger with one active item; the SDK delegation seam has
   no dependency graph (PARTIALLY_SUPPORTED).
3. **No independent qualification boundary for a delegated result.** A worker's
   output reaches the parent as `result.text`; TWL host verification exists but is
   not applied to subagent output (PARTIALLY_SUPPORTED).

Ownership of adjacent gaps that must NOT be re-opened here: delegation-depth
policy is owned by **DHP-03-06** (`DEFER_UNESTABLISHED_RESTRICTION`, D2, deferred in
DHP-04 `deferred-backlog.md`); background job lifecycle by **BWA**;
decomposition/admission/verification by **TWL**.

## 4. Benign workload and candidate measurement (design only, not executed)

Workload: independent unit-test maintenance in two non-overlapping modules of an
operator-approved local scratch worktree (e.g. two disjoint `*.test.ts` files), or
coordinated read-only source analysis. Baseline comparison design: run the same
bounded workload (a) sequentially in one session and (b) with two parallel
`spawn_agent` workers in one session, under identical model and resource budgets,
local only, no external targets, no unattended operation. Measured: elapsed
wall-clock, gate correctness (`bun test`/typecheck on the result), write-collision
/ lost-update incidents, rework/review time, duplicate or failed jobs, evidence
quality. This is a *proposed benchmark* — no elapsed-time benefit is claimed or
measured in this ACT; all benefit statements are INFERRED.

## 5. Recommended next ACT (one; not registered, not executed)

`ACT-CLINEMM-HAA-07-01-SEQUENTIAL-VS-CONCURRENT-DELEGATION-BASELINE-01` —
reproduction/evidence acquisition only.

- Acceptance criterion (measurable): one operator-approved benign workload is
  executed twice (sequential, then two-worker parallel) on an identical bounded
  input set with fixed model/resource budgets, and the ACT reports elapsed
  wall-clock, gate pass/fail, write-collision/lost-update incident count, rework
  cost and evidence quality as one comparable table; the isolation gap is recorded
  as REPRODUCED or NOT_REPRODUCED with the observed incident evidence.
- Evidence boundary: local scratch worktree + this repository's existing gates;
  no production code change; no new mechanism.
- Non-goals: orchestrator/scheduler design, worktree-to-execution binding
  implementation, TWL/BWA changes, delegation-depth policy (DHP-03-06), HAA-07
  epic registration, any model-provider or agent-activation change.

## 6. Known limits and reopen condition

- External anchors were read as rendered documentation on 2026-12-23; no immutable
  commit SHA was exposed on the Taskplane page and none was fetched
  (UNAVAILABLE_FROM_TRACE); no external source was cloned or executed. Statuses
  are `README_CLAIM`, not verified implementation. The dsh.fish page disclosed
  "Indexed at commit 032e2c9" for dsh-taskswarm (documentation index, not a
  verified checkout).
- Live behavior of a real concurrent delegation was NOT executed in this ACT
  (LIVE_UNOBSERVABLE within this scope).
- Existing executed receipts cited are prior ACT evidence; nothing here claims a
  newly executed test.
- Reopen condition: if the baseline comparison above is separately authorized and
  shows collisions or gate interference, the successor question is the smallest
  execution-bound isolation or serialization boundary — not a new orchestration
  substrate.


