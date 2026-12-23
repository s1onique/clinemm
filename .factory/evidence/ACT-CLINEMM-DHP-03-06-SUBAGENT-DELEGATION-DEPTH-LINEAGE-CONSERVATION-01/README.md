# ACT-CLINEMM-DHP-03-06-SUBAGENT-DELEGATION-DEPTH-LINEAGE-CONSERVATION-01

Terminal disposition: **D2 DHP03_06_PARTIAL_OR_DEFERRED**

Adoption branch: **DEFER_UNESTABLISHED_RESTRICTION** (no production change)

## Scope

Bounded defensive source qualification of an **existing** ClineMM
delegation-depth restriction and authoritative delegation-lineage conservation.
No expansion of delegation or execution capability.

## Custody (W0.1)

- ENTRY branch `main`, HEAD `5ce9e3bb952caee12b673f77bc5d19e222beb541`,
  tree `350623d9d744d9ba80fc26deb508460422d1d180`; tracked/staged worktree
  CLEAN; protected stashes preserved (`stash@{0}: On main: daf01-wip`,
  `stash@{1}: WIP on main: b2bf0c6c1 ...DURABLE-JOB-OBSERVATION...`);
  foreign prunable worktrees untouched; no fetch/switch/merge/stash mutation.

## DHP-02-C6 custody and comparison pins (W0.2)

- Canonical snapshot `factory/inventories/harness-parity/dsh/semantic.dsh02c6.json`
  sha256 `88399856484b7443d68310271631dd7d9d57bb257d8f61992be8d47abd15ac0a`,
  git blob `2fdb981aacb805f9c90e07da4072096baf6818fb` — both verified equal.
- DSH comparison pin (read-only): `9e7a0955611d0ce6ad198b8b750cbb90ee1d120b` /
  tree `50ec9a28326696d59225d524c65c8470f795f14d` (external, absent from this
  repository; pins never advanced).
- ClineMM comparison pin (read-only): `f53b976a1c92ebdb8b5c46627863230267dfefa2`
  / tree `106c808d43845e331a75b7d0e705dd6e63db909b` (commit present in history).
- C6 matrix cohort B `agent.subagent.depth`: DSH `DSH_STRONGER`, ClineMM
  `ABSENT_WITHIN_DECLARED_SCOPE` — "no delegation-depth accounting or depth cap
  was located in the searched subagent/team spawn seams."

## Predecessor evidence preserved (W0.3)

- DHP-03-05 version-boundary closure (14/14, no historical migration chain).
- DHP-03-04-C3 atomic acknowledgement conservation.
- DHP-03-02-C1 durable reference conservation.
- All predecessor evidence bytes preserved byte-for-byte; untouched.

## Decisive W0 finding: the effective limit is UNESTABLISHED

There is **no persisted delegation-depth field, no maximum-depth cap, and no
depth-restriction owner** anywhere in ClineMM production source at the pin.

- `SessionLineage` = `{ parentSessionId?, agentId?, parentAgentId?,
  conversationId?, isSubagent: boolean }` — **no depth**
  (`sdk/packages/shared/src/session/records.ts:26-32`).
- `SessionRow` / `SessionManifestSchema` persist the same lineage fields — no
  depth (`session-row.ts:6-34`, `session-manifest.ts:6-28`).
- `isRootSessionRecord = isSubagent !== true && !asTrimmedString(parentSessionId)`
  (`sdk/packages/core/src/runtime/host/history.ts:84-90`).
- `TeamChildSessionManager.buildSubsessionRow` sets `parentSessionId`,
  `parentAgentId`, `agentId`, `isSubagent: true` — no depth
  (`team-child-session-manager.ts:74-124`).
- `spawn_agent` tool / `createSessionSpawnTool` / `buildDelegatedAgentConfig`
  carry no depth accounting or cap
  (`spawn-agent-tool.ts:117-204`, `spawn-tool.ts:121-193`,
  `delegated-agent.ts:131-166`).
- Negative searches: `delegationDepth` = 0, `subagentDepth` = 0, `depth` = 0 in
  the session/team/host/shared-session seams. `maxDepth` occurs only in
  unrelated code (file search, telemetry flattening, tdp04 graph profiler,
  task-state explorer test).

Per the ACT: "A cap must be established by the incumbent or separately approved
policy; selecting a new limit is outside this ACT." No numeric default cap was
invented; no root was inferred from missing lineage; caller metadata was not
treated as authoritative.

## Disposition

`DEFER_UNESTABLISHED_RESTRICTION` → **D2**. No production change was made. The
missing prerequisite is recorded and the exact reopen condition named (see
`qualification.json`).

## Reopen condition

A separately approved policy must establish, in production source:

1. an **authoritative persisted delegation-depth field** with a defined owner;
2. an **effective maximum-depth cap** value and its boundary interpretation
   (the incumbent's own arithmetic convention, not an assumed one);
3. a **compatible metadata/persistence contract** carrying that depth;
4. a **decision boundary** where the cap is enforced.

Then this ACT can be reopened to qualify the restriction (R1–R6, F1–F6, proof
audit, compiled-oracle correspondence).

## Unobserved boundaries / prohibitions

- No agents, subprocesses-as-witnesses, external targets, tools, background
  jobs or provider calls were executed as witnesses.
- No DSH runtime, no live delegation, no provider, no network, no push, no
  release, no VSIX packaging, no host activation, no automatic replay.
- The depth restriction (had it existed) is not a bound on total work, breadth,
  cost or execution permissions; none of those guarantees is claimed.
