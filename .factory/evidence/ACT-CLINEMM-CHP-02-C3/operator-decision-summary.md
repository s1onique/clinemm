# ACT-CLINEMM-CHP-02-C3 — operator-facing functional decision summary

Scope: sessions, workspaces, subordinate agents and asynchronous execution.
Evidence class: STATIC_PRODUCTION_PATH at the pinned trees; no live or executed witness.

## Operator questions, answered from source

- **Can I resume, fork, rewind, transfer and recover work? What survives an interruption?**
  Both harnesses persist sessions and can resume, fork and rewind. OpenCode additionally offers session export/import
  (transfer), session directory move, archive/unarchive, and a filesystem restore bound to the rewind; it records a
  durable execution CLAIM so a turn that never completed is identifiable after boot. ClineMM persists session rows and
  restores a checkpoint as a worktree TRANSACTION that refuses to discard commits made since the checkpoint.
- **Can multiple tasks execute concurrently, and with what isolation, ownership, cancellation and result delivery?**
  Both track several independent sessions with per-session ownership. OpenCode keys run ownership per session and
  exposes an interrupt with a reason; its stop is recursive over queued input, jobs and child sessions. ClineMM tracks
  ActiveSession per session; sessions SHARE the workspace, so concurrent editing is a shared-workspace risk rather than
  an isolation guarantee. No throughput or race-safety claim is made on either side.
- **Can I delegate bounded work to another agent and keep the parent session?**
  Yes on both. OpenCode supports nested subagents with an enforced depth limit (default 2). ClineMM's subagents are a
  CLI/Desktop surface (the VS Code and JetBrains extensions do not use them) and no depth ceiling was located: a
  subagent can start subagents of its own.
- **Can I create/manage independent workspaces, inspect changes and restore checkpoints?**
  Yes on both. OpenCode has a core worktree service with pluggable strategies; ClineMM has editor-host worktree
  handlers. Both diff between captured boundaries; OpenCode's diff is explicitly session-keyed, ClineMM's is
  checkpoint-run-keyed. Both refuse destructive restores in the presence of divergence.
- **What local automation or remote session functionality is supported?**
  OpenCode ships a full core automation service (cron and event triggers, one elected scheduler per database,
  pause/resume/run-now). ClineMM ships a CLI `schedule` command that delegates to a client; its dispatch/persistence is
  not established here (reopen). OpenCode exposes inbound HTTP session access gated by a managed-policy access
  decision; ClineMM's `remote/` package is outbound SSH remote-environment provisioning (a different contract).

## Strengths

**OpenCode considerations**
- Durable session inbox backlog with explicit promotion scopes (`Promotable`, `Reach`) and an explicit `LifecycleConflict`.
- Durable execution claim + subtree abandonment so an interrupted turn is distinguishable after restart.
- First-class session fork, revert that can restore filesystem snapshots together with history, export/import transfer,
  session move, archive.
- Enforced subagent nesting depth (default 2) with a refusal that names the setting.
- Core automation service with cron + event triggers and an elected scheduler.
- Inbound remote-access decision at the HTTP middleware boundary.

**ClineMM considerations**
- A separate pure decision kernel for background notification (compiled Elm) with typed decisions and fail-closed audit
  classifications; the TS adapter never mutates the kernel global.
- Explicit separation of background-result SETTLEMENT from DELIVERY, idempotent on job identity, with an explicit
  settled-but-not-yet-delivered state and an OLDEST-unsettled reclaim rule.
- Destructive checkpoint restore guarded by a private restore-transaction ref and an explicit refusal when the branch
  has moved ahead; conversation rewind is separately selectable from workspace rollback.
- Worktree branch deletion on worktree removal, and a command guard that blocks `git worktree add` from the model shell.

## Common functionality (shared contract)
Durable session records; list/search/load history; fork; rewind to a boundary; queue vs steer input; per-session run
ownership and interrupt; recursive stop; first-class worktree create/list/remove; captured-boundary snapshots and
diffs; asynchronous job tracking and result delivery; subagent delegation; multiple concurrent sessions.

## Deliberate omissions / not reviewed
- No model/provider, tool-catalogue, skills/plugins/MCP, UI-breadth or general governance comparison in this cohort.
- No live behaviour, performance, cost, race-safety, external-service or security-effectiveness claim.

## Adoption candidates (OpenCode advantage)
1. **agent.subagent.depth** — ADOPT. A spawn-depth refusal boundary. User benefit: a bounded delegation tree instead of
   an unbounded chain. Integration boundary: the spawn decision in the team/spawn_agent path plus one config default.

No other OpenCode-only advantage was qualified in this cohort; the remaining differences are PARTIAL_OVERLAP where each
side has a distinct but comparable mechanism.

## Unresolved (explicit reopen)
- session.automation: ClineMM schedule dispatch ownership and persistence not established.
- session.remote: ClineMM inbound client/server session-access surface not established.
- agent.subagent: the ClineMM host capability gate that disables `spawn_agent` in the VS Code host was not located.
