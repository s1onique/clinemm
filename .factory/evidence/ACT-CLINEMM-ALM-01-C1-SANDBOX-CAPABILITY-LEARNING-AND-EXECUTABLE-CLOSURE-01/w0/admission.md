# ACT-CLINEMM-ALM-01-C1 — W0 admission

Short ID: ALM-01-C1 · Date: 2026-12-29

## Repository custody (observed, not assumed)

| Fact | Observed value |
| --- | --- |
| Root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm` |
| Branch | `main` |
| HEAD | `1d02c036f6ff4a0d2eb60f013e92600899b6c37c` (matches the preparation observation) |
| `git status --porcelain=v1` | EMPTY (no modified, staged, or untracked) |
| Stashes preserved untouched | `stash@{0}` `daf01-wip`; `stash@{1}` `WIP on main: b2bf0c6c1 …` |
| Worktrees preserved untouched | the pre-existing `/private/tmp/*` worktrees (mostly prunable) — no prune/reset/clean/checkout |
| In-progress operations | none (clean porcelain ⇒ no merge/rebase/cherry-pick marker) |

No foreign work was touched. No unexpected tracked dirt was present.

## Parent ALM-01 seal verification (SHA-256, actual hashes)

Parent evidence directory:
`.factory/evidence/ACT-CLINEMM-ALM-01-SCOPED-APPROVAL-LEARNING-AND-SHADOW-EVIDENCE-01/`

| Member | SHA256SUMS value | Observed `shasum -a 256` | Match |
| --- | --- | --- | --- |
| `w0/admission.md` | `f18bb9717bd4fdd7c10e0299e8adf8fdcfb6d93fdf301bf700d376c4e31de0a8` | `f18bb9717bd4fdd7c10e0299e8adf8fdcfb6d93fdf301bf700d376c4e31de0a8` | ✅ |
| `w1/red-green-ablation.md` | `20c46ed8f36866b22c33fca821296732f976cdd0a6a0f31cbb386735a75ea5e5` | `20c46ed8f36866b22c33fca821296732f976cdd0a6a0f31cbb386735a75ea5e5` | ✅ |
| `TERMINAL-REPORT.md` | `e3bb1f11f2ec3544b4236afe0a5f3b7bd4d9f5daf6bf12bc961d3417e3117ba3` | `e3bb1f11f2ec3544b4236afe0a5f3b7bd4d9f5daf6bf12bc961d3417e3117ba3` | ✅ |

Parent retained commits (verified present in `git log --oneline`):
`e893701a6` (W1 consent), `241866fca` (fixture type repair), `22e40243d` / `68d4caa52` / `1d02c036f` (evidence seals),
`ab6b69b92` (baseline RED). W1 only is qualified; parent W2–W5 were not completed; the parent's stale
W2 sentence is superseded here (never rewritten).

## Frozen corpus digests (actual hashes)

| Artifact | Declared | Observed | Match |
| --- | --- | --- | --- |
| `.factory/evidence/ACT-CLINEMM-AA-05-34-C2-READINESS-DELIVERY-AND-EXECUTABLE-EFFECTIVENESS-CLOSURE-01/w0/frozen-AA05-34-workload-ledger-108.json` | `bfe3fb9929478514a4e54635ed19d6373d0b4250518e4da55214521a6d477fad` | same | ✅ |
| `.factory/evidence/ACT-CLINEMM-AA-05-34-TASK-ADMISSION-AND-PREREQUISITE-FRICTION-REDUCTION-01/w0/workload-ledger.json` | `bfe3fb9929478514a4e54635ed19d6373d0b4250518e4da55214521a6d477fad` | same | ✅ |

`CORPUS_DELTA=NONE`. Neither frozen ledger was modified or reconstructed. The 103-row prefix ledger digest
was not re-derived in this session (recorded as NOT_REOBSERVED, not reconstructed).

## Toolchain (observed)

`bun`/`bunx`/`node` are not on the non-login PATH; they resolve at `/opt/homebrew/bin/*` (per parent admission and
this session's invocations `env -C apps/vscode /opt/homebrew/bin/bun x vitest run …`).

## Execution-environment note (honest)

The host refuses composed shell requests under task-scope ALL ("a composed form cannot establish the workspace
resource authority for its members"). All measurements were taken through single non-composed commands.
This is a tool constraint, not a product defect.
