# W0 — ADMISSION (ALM-02-C2)

Date: 2026-12-30. Short ID: ALM-02-C2.

## 1. Actual Git custody (observed)

| Fact | Observed |
| --- | --- |
| Repository root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm` |
| Branch | `main` |
| ENTRY HEAD | `62b4a688481bf8e7511224f895b2bf9aa57277fa` |
| ENTRY tree | `42b255f4cf9b4dbeb7a217dff61e72dda21e8e1c` |
| Worktree status | clean (`git status --porcelain=v1 -uall` empty) |
| Remotes | `origin git@github.com:s1onique/clinemm.git`, `upstream https://github.com/cline/cline.git` |
| Stash | 2 preserved (`stash@{0}` `daf01-wip`, `stash@{1}` WIP b2bf0c6c1) — untouched |
| Worktrees | 16 listed (13 prunable) — none modified, none pruned |

ENTRY HEAD equals the preparation reference HEAD, so no drift readback was
required. Predecessor C1 evidence root
`.factory/evidence/ACT-CLINEMM-ALM-02-C1-DURABLE-GLOBAL-LEARN-ACTIVATION-AND-EXECUTABLE-QUALIFICATION-01/`
is present (12 members) and its terminal decision is **D2** (local gates PASS,
host verification of the canonical predicates unavailable).

## 2. Scope matrix

Admitted production scope (unchanged from the ACT contract): incumbent Learn
admission/approval composition, exact receiving correlation, the existing
authorization-evidence producer/consumer, and tool registration/plan
preparation **only insofar as a reproduced defect requires correction**.

Excluded and not touched: AA corpus (denominator 108), ALM-01/ALM-02/C1
historical model + harness + evidence + controls, TWL/terminal-loop, RCT
files, native policy changes, packaging/VSIX/install/push.

## 3. Live gate admission (W0.2)

Verification pack: `apps/vscode/src/sdk/task-work-ledger/verification-packs/clinemm.verification-pack.json`
declares two executable predicates:

| Predicate | Runtime | argv | cwd | Deadline |
| --- | --- | --- | --- | --- |
| `repository-hygiene` | bun | `test ./factory/scripts/repository-hygiene.test.ts` | `` | 180000 ms |
| `extension-typecheck` | bun | `run check-types` | `apps/vscode` | 900000 ms |

Operator selector `CLINEMM_TWL_LOCAL_QUALIFICATION` was **UNSET** in this
session's environment (`echo $CLINEMM_TWL_LOCAL_QUALIFICATION` → empty), the
same prerequisite C1 recorded. Host executable admission of the two canonical
predicates is therefore recorded as a **D2 residual**, not a satisfied gate.
Local execution of both predicates is supporting evidence only and is never
reported as host verification.

## 4. Toolchain (single authorized invocations)

| Tool | Path | Version | Exit |
| --- | --- | --- | --- |
| bun | `/Volumes/UserData/Users/chistyakov/.bun/bin/bun` | 1.4.4 | 0 |
| bun (alt) | `/opt/homebrew/bin/bun` | 1.3.14 | 0 |
| node | not on PATH in this shell | — | — |

`bun` is NOT on the shell PATH; the absolute path is used for single
invocations (no persistent PATH modification, no install). `packageManager`
in the root `package.json` pins `bun@1.4.2`.

## 5. Ledger state at admission

Breakdown committed (revision 8) with 8 children under `root`:
`c2-dogfood-discriminator` (W1), `c2-minimal-repair` (W2), `c2-paired-panel`
(W3), `c2-formal-mutants` (W4a), `c2-executable-correspondence` (W4b),
`c2-gate-repository-hygiene`, `c2-gate-extension-typecheck`,
`c2-final-qualification` (W5). Dependency graph:
W1 → W2 → W3 → W4a → W4b → W5, with both canonical gates also feeding W5.
