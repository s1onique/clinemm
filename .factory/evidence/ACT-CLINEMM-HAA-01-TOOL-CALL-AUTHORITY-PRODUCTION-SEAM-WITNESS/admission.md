# ACT-CLINEMM-HAA-01 — Admission (W0)

Date: 2026-12-18
Operator-owned checkout: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`

## Repository identity & custody (observed at entry)

- `origin` = `git@github.com:s1onique/clinemm.git`
- branch = `main`, upstream = `origin/main`
- **ENTRY_HEAD** = `3a06619ae38ebebb63687d7370ace9a538cf1163`
- **ENTRY_TREE** = `3f59b1db969fea6416cd589e3bd25c7a3d6bf0f0`
- Tracked working tree clean at entry (no tracked dirt).
- Stashes: one protected stash `stash@{0}` (`SEP01-baseline-vscode`) — preserved, not popped/stashed/switched.
- Worktrees: two prunable detached worktrees under `/private/tmp` — untouched.
- No push performed. No VSIX build/install. No native command execution. No live provider workload.

## Inherited evidence custody (verified at entry)

- HAR-04 dossier `.factory/evidence/ACT-CLINEMM-HAR-04-PI-OHMYPI-STATIC-ARCHITECTURAL-RECON-01/`
  SHA256SUMS verified `shasum -a 256 -c` rc=0 (15 entries OK).
  Subject HEAD `8902f5ce34de937c9d7b84df2b061d402978d10b`, TREE `c79ecbe27704078868cda5a09e965ec95fdce83c`.
  Reported evidence successor `24786a53af50` resolves to a **DIVERGENT** commit
  (`24786a53af50d3eef21f2eb2e1d5135e2a3a8a1a`, TREE `153698ebd5…`, same HAR-04
  subject message) that is neither ancestor nor descendant of ENTRY_HEAD — so it
  is documented, not assumed; current source was re-read directly.
- VTK-AA `ACT-CLINEMM-VTK-AA-01-C3-C3-C5` evidence root has **no SHA256SUMS**
  (recorded as absent; not derived retroactively). Its witness
  `apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c5.execution-constraint-authority.host.test.ts`
  is present at current HEAD and establishes the production-to-dispatch closure
  reused as the W2 reference route.
- All prior dossier roots preserved unchanged (not modified by this ACT).

## Relevant feature profiles / authority (observed)

- Tool-call authority route is owned by `@cline/agents` `AgentRuntime`
  (prepareToolExecution / executePreparedTool) composed with `@cline/core`
  production tool `createShellTool` and the ClineMM host policy
  `evaluateCommandToolApprovalWithPlan` (apps/vscode/src/sdk/sdk-tool-policies.ts).
- ClineMM vscode hook layer: `buildAgentHooks` (apps/vscode/src/sdk/hooks-adapter.ts)
  returns a `beforeTool` whose result is `mapStopOrContextResult(...)` — it may
  express `{stop,reason}` or `{appendContext}` but **never `input`**. So the
  vscode route has no hook argument-rewrite channel (see seam-map exclusions).

## Scope actually exercised

- W1 / C10 bounded slice: R01 (positive baseline), R06 (canonical-equivalence
  normalization), R03 (schema-invalid rejection) through the real production
  route, with the sole substitution being the physical terminal effect (a
  `ShellExecutor` spy) and model emission (scripted model).
- NOT executed / excluded rows are named in `witness-matrix.json`.

EVIDENCE CLASS: REAL_PRODUCTION_SEAM. LIVE_STATUS: NOT_LIVE.
PRODUCTION_DELTA: NONE (test-only commit).
