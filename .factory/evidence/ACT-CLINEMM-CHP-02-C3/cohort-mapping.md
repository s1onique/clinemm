# ACT-CLINEMM-CHP-02-C3 — W2 functional cohort mapping (16 admitted IDs)

Pins: ClineMM clinemm-current 20a7e05108e92839a271618815cb31de9ea8c14a (tree 05bc7738ff8c6b71ece1c7a8e082e0e54c1d1da9);
OpenCode v2.6.6 bd15a6c20e7fc1af357e209f5627f184e644c40c (tree 2ecf21f6f88ff20ee383e342f582af77cd90c9a2).
Evidence class for every positive row: STATIC_PRODUCTION_PATH (source-only; no executed/live witness).

| ID | OpenCode availability | ClineMM availability | Comparison | Intent |
| --- | --- | --- | --- | --- |
| session.persistence | REACHABLE_DEFAULT | REACHABLE_DEFAULT | PARTIAL_OVERLAP | KEEP |
| session.history | REACHABLE_DEFAULT | REACHABLE_DEFAULT | PARTIAL_OVERLAP | KEEP |
| session.admission | REACHABLE_DEFAULT | REACHABLE_DEFAULT | PARTIAL_OVERLAP | KEEP |
| session.lifecycle | REACHABLE_DEFAULT | REACHABLE_DEFAULT | PARTIAL_OVERLAP | KEEP |
| workspace.worktree | REACHABLE_DEFAULT | REACHABLE_DEFAULT | PARTIAL_OVERLAP | KEEP |
| workspace.snapshot | REACHABLE_DEFAULT | REACHABLE_DEFAULT | PARTIAL_OVERLAP | KEEP |
| workspace.diff | REACHABLE_DEFAULT | REACHABLE_DEFAULT | PARTIAL_OVERLAP | KEEP |
| session.recovery | REACHABLE_DEFAULT | REACHABLE_DEFAULT | PARTIAL_OVERLAP | KEEP |
| session.background | REACHABLE_DEFAULT | REACHABLE_DEFAULT | PARTIAL_OVERLAP | KEEP |
| session.background.result | REACHABLE_DEFAULT | REACHABLE_DEFAULT | PARTIAL_OVERLAP | KEEP |
| agent.subagent | REACHABLE_DEFAULT | REACHABLE_GATED | PARTIAL_OVERLAP | KEEP |
| agent.subagent.depth | REACHABLE_DEFAULT | ABSENT_WITHIN_DECLARED_SCOPE | OPENCODE_ONLY | ADOPT |
| agent.parallel.sessions | REACHABLE_DEFAULT | REACHABLE_DEFAULT | PARTIAL_OVERLAP | KEEP |
| cm.background.elm | ABSENT_WITHIN_DECLARED_SCOPE | REACHABLE_DEFAULT | CLINEMM_ONLY | KEEP |
| session.automation | REACHABLE_DEFAULT | REACHABLE_GATED | PARTIAL_OVERLAP | KEEP (REOPEN: ClineMM dispatch ownership/persistence) |
| session.remote | REACHABLE_DEFAULT | REACHABLE_DEFAULT | PARTIAL_OVERLAP | KEEP (REOPEN: ClineMM inbound session access) |

## Key bilateral contract differences (source-bound)

- **session.persistence** — OpenCode: one drizzle SQLite `SessionStore` is the transcript authority AND carries the
durable execution claim (`claim`/`release`/`listSuspended`/`countResume`/`abandonSubtrees`). ClineMM: the transcript
object `ConversationStore` is in-memory per session (`resetForRun`/`clearHistory`/`restore`); durability lives in a
separate seam (`UnifiedSessionPersistenceService` + `LocalSessionPersistenceAdapter` over `SqliteSessionStore`, with
`status_lock` optimistic update).
- **session.history** — OpenCode has first-class `Session.fork`, `SessionRevert.stage/clear/commit` (restores filesystem
snapshots with the rewind via the `files` flag), `SessionTransfer` export/import, `SessionMove`, archive. ClineMM fork is
lineage metadata (`createForkSessionMetadata`, which strips handoff fields), rewind is a checkpoint restore
(`restoreCheckpoint` -> `createCheckpointRestorePlan` + `trimMessagesToCheckpoint` + `applyCheckpointToWorktree`), history
search is `session-history-search.ts`; no export/import transfer or session directory move on this seam.
- **session.admission** — OpenCode admission is a DURABLE DB backlog (`SessionInboxTable` + `enqueued_seq`, doorbell rung
atomically, `Promotable`/`Reach` scopes, `LifecycleConflict`, compaction coalescing). ClineMM is RUNTIME state
(`PendingPromptService.pendingPrompts[]`, delivery `queue|steer`, terminal-wake coalescing under
`COALESCED_TERMINAL_WAKE_MAX_BYTES = 32768`). Durable admission for ClineMM is a separate capability `cm.admission.durable`
(linked, not re-counted).
- **session.lifecycle** — OpenCode `SessionRunCoordinator` (active/draining/activeNonStopping/interrupt(key,reason)/
interruption(key)/awaitIdle, `interruptEpoch`) + `SessionStopTree.stopTree` recursive stop (inbox -> jobs.cancelSession(quiet)
-> interrupt+wait -> children, children marked stopping first). ClineMM owns this on the VS Code host
(`sdk-session-lifecycle.ts`); completion/continuation authorities are separately qualified (`cm.completion.elm`,
`cm.continuation.cardinality`).
- **workspace.worktree** — OpenCode: core `Worktree` service + `WorktreeTable` + pluggable strategies + project association.
ClineMM: editor-host protobuf controller handlers over `utils/git-worktree`; `listWorktrees` refuses multi-root; the
command guard blocks `git worktree add` from the model shell.
- **workspace.snapshot** — OpenCode `Snapshot` (capture/files/diff/restore over a private git snapshot repo; best-effort
capture returns undefined; gated on `location.vcs?.type==='git' && state.enabled`). ClineMM checkpoint restore is a worktree
TRANSACTION (`refs/cline/restore-transactions/<uuid>`, commit/rollback) and REFUSES when the branch has moved ahead.
- **workspace.diff** — OpenCode session-keyed (`Session.diff` + `Snapshot.diff` with explicit from/to snapshot IDs and caller
context). ClineMM checkpoint-run-keyed (`checkpoint-diff.ts`); `sdk-checkpoints.ts` only selects the boundary user message.
- **session.recovery** — OpenCode durable claim = write-ahead intent; `abandonSubtrees` drops subtrees and deletes running
Job rows; `job/recovery.ts` Recovery union rehydrated on restart. ClineMM: optional `persist`/`restore` on the durable job
store ('recovery is supported exactly as far as the host persists it, and no more'); `agent-runtime.ts` session-side path.
- **session.background** — OpenCode job types are explicit: shell (persistent), image, video, codemode, subagent
(`parentSessionID`/`afterSeq`); `SessionBackground.outstanding` includes descendants; `BlockingItem job|inbox|active`.
ClineMM: host-owned command jobs (`command-job-manager.ts`) + durable lifecycle/terminal reconciliation. A shell job is NOT
claimed equivalent to a model run or subagent session.
- **session.background.result** — OpenCode delivery rides the inbox/doorbell; `background-result.ts` is a 197-byte render
helper; actual delivery in `restart.ts` (`jobs.completeBackground(notificationID)`). ClineMM separates SETTLEMENT from
DELIVERY explicitly; idempotent settlement on job identity; OLDEST unsettled reclaim; the Elm decision is `cm.background.elm`.
- **agent.subagent** — OpenCode `SubagentJob.start`/`rehydrate`, `jobs.awaitHeld` keeps a held job open across idle turns
until ack/cancel; cancel hook settles a cancelled report only for a real caller cancel. ClineMM: `spawn_agent` tool_call hook
-> `team-child-session-manager` upsert; docs restrict subagents to CLI + Desktop (VS Code/JetBrains do not use them).
- **agent.subagent.depth** — OpenCode enforces `experimental.subagent_depth` (default 2) at the spawn decision
(`SubagentDepth.reached`; refusal text names the setting). ClineMM: no such boundary in the declared perimeter.
- **agent.parallel.sessions** — OpenCode keys ownership per session; children tracked as a subtree. ClineMM tracks
`ActiveSession` per session in the runtime host; sessions share the workspace (shared-workspace risk, not isolation).
- **cm.background.elm** — ClineMM TS adapter over an Elm `Platform.worker` kernel; typed `ConsumeDecision` plus fail-closed
audit classifications; the ELM terminal vocabulary excludes a never-started state. OpenCode has no Elm/equivalent kernel.
- **session.automation** — OpenCode core `Automation` service (cron/event triggers, SQLite lease elects one scheduler,
pause/resume/runNow/remove, interrupted-by-edit run recorded skipped). ClineMM CLI `schedule` command delegating to a
client (`schedule/client.ts`, import-export); dispatch ownership/persistence NOT established (REOPEN).
- **session.remote** — OpenCode: inbound HTTP server + `remote-access` middleware refusing non-loopback/paired requests
when managed policy `experimental.server.pair` denies (403, no tunnel). ClineMM `remote/` is OUTBOUND SSH
remote-environment provisioning (`remote-environments.json`, `.cline/remote`, `CLINE_SSH_PATH`). Only partially comparable.

## Counterevidence / limitations

- No live behaviour, comparative performance/cost, race safety, external-service qualification or universal-enforcement
  claim is made; evidence is STATIC_PRODUCTION_PATH source comparison at the pinned trees only.
- `session.automation` and `session.remote` carry a MATERIAL UNKNOWN (see counts-and-unknowns.md); their PARTIAL_OVERLAP
  classification rests on the surface that IS established on each side and is explicitly scope-limited.
- Existing ClineMM capabilities `cm.admission.durable`, `cm.continuation.cardinality`, `cm.completion.elm`,
  `cm.verification.twl` and `cm.resource.admission` are LINKED, not re-counted as new wins.
