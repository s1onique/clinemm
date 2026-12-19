# ACT-CLINEMM-HAA-01-C1 — Admission & Custody

Date: 2026-12-19 (entry custody observed)
Operator-owned checkout: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review`

## Repository identity & custody (observed at entry)

- `origin` = `git@github.com:s1onique/clinemm.git`
- branch = `main`, upstream = `origin/main`
- **ENTRY_HEAD** = `32f3acf2b263a75bb47719053c37eac92ef41292`
- **ENTRY_TREE** = `eea138a90fb73100c8caed122a057820cf674032`
- Tracked working tree clean at entry (no tracked dirt). The only untracked
  paths are the new C1 witness test and this evidence root, created by this ACT.
- Stashes: `git stash list` returned empty (0 entries) — no protected stash to pop/alter.
- Worktrees: single worktree (`git worktree list` → one entry at `main`).
- No push performed. No VSIX build/install. No native command execution. No live provider workload.

## Predecessor custody (verified)

- Parent `ACT-CLINEMM-HAA-01-TOOL-CALL-AUTHORITY-PRODUCTION-SEAM-WITNESS` entry
  `3a06619ae38ebebb63687d7370ace9a538cf1163` is an ANCESTOR of ENTRY_HEAD
  (`git merge-base --is-ancestor` → YES), so the parent subject source is
  contained in this checkout.
- Parent evidence root `.factory/evidence/ACT-CLINEMM-HAA-01-TOOL-CALL-AUTHORITY-PRODUCTION-SEAM-WITNESS/`
  `shasum -a 256 -c SHA256SUMS` → rc=0, 12/12 entries OK (recorded verbatim; root left
  byte-preserved). Parent disposition preserved: D3 (partial, bounded).
- Incumbent VTK-AA witness roots observed (custody, not reopened):
  - `ACT-CLINEMM-VTK-AA-01-C3-C3-C2` → `SHA-256SUMS` present
  - `ACT-CLINEMM-VTK-AA-01-C3-C3-C2-C1` → `SHA-256SUMS` present
  - `ACT-CLINEMM-VTK-AA-01-C3-C3-C2-C2` → `SHA-256SUMS` present
  - `ACT-CLINEMM-VTK-AA-01-C3-C3-C3` → `SHA256SUMS` present
  - `ACT-CLINEMM-VTK-AA-01-C3-C3-C5` → **NO manifest** (actual custody; recorded
    as absent — not invented or backfilled, matching the parent admission)
  - `ACT-CLINEMM-VTK-AA-01-C3-C3-C5-C2` → `SHA256SUMS` present
- VTK-AA parent dispositions were NOT reopened or modified by this ACT.

## What differed from the parent slice

Parent HAA-01 exercised the real `createShellTool` + real evaluator but BYPASSED
the interaction coordinator (direct evaluator callback). Incumbent VTK-AA
response-ownership exercised the real coordinator + real ingress through a
permissive STUB `run_commands` tool (no canonicalizer/validator). This C1 ACT
composes both: REAL `createShellTool` (`normalizeRunCommandsToolInput` + zod
`validateInput`) wired to the REAL `SdkInteractionCoordinator` occurrence-bound
approval authority and the REAL webview response ingress, dispatched through the
REAL `AgentRuntime` to a counted terminal sink.

## Scope actually exercised (bounded)

- W0 entry gates: parent HAA-01 focused rows + incumbent VTK-AA witnesses re-run at
  ENTRY_HEAD (see `qualification.json` for exact commands/counts).
- W1: R05 occurrence-bound approval + stale/duplicate response discrimination.
- W2: R04 residual (changed authority fact) + R07a authorized-plan-to-consumer +
  R07b handoff revocation + R08 hard-DENY / schema guard.
- W3: R06/I3 raw-M → canonical-B effective revision + result + representation.

## Explicit exclusions preserved

- R02 hook argument-rewrite: retained GUARDED_DOMAIN_EXCLUSION (no reachable vscode
  hook input-rewrite channel at ENTRY_HEAD: `hooks-adapter.ts` `beforeTool` returns
  stop/context only). No invented hook mutation seam.
- R07c mandatory execution-constraint manager: composed via INHERITED incumbent
  VTK-AA C3-C3-C5-C2 W2 S01–S04 witness (separate seam fixture) — no native Seatbelt
  claim, no new manager witness authored.
- R09/R10/R11 composite decline/stop/reverse-order and durable recovery are deferred
  to HAA-01-C2 / HAA-02 (not executed here).

EVIDENCE CLASS: REAL_PRODUCTION_SEAM. LIVE_STATUS: NOT_LIVE.
PRODUCTION_DELTA: NONE (test-only commit).
