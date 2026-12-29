# ACT-CLINEMM-ALM-01 — W0 admission record

Short ID: ALM-01
Date: 2026-12-29
Decision recorded: **D2 — ALM01_BOUNDED_ADMISSION_EVIDENCE_OR_QUALIFICATION_RESIDUAL** (see TERMINAL-REPORT.md)

## Repository identity at admission

| Fact | Observed value |
| --- | --- |
| Root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm` |
| Branch | `main` |
| HEAD at admission | `c36b6cab845e8775f67912e499dfb5f40d30684f` |
| `git status --short --untracked-files=all` | EMPTY (no modified, no staged, no untracked) |
| In-progress Git operations | none (`MERGE_HEAD`, `REBASE_HEAD`, `CHERRY_PICK_HEAD`, `BISECT_LOG`, `rebase-merge`, `rebase-apply` all absent) |
| Stashes preserved untouched | `stash@{0}` = `daf01-wip`; `stash@{1}` = `WIP on main: b2bf0c6c1 ...` |
| Worktrees preserved untouched | pre-existing `/private/tmp/*` worktrees, mostly prunable — **no prune, no reset, no clean, no rebase, no checkout, no stash/pop** |

### Preparation-vs-admission drift (checked, not assumed)

The preparation note reported HEAD `1debf5092424296588f44a1a92660b7dfb8cbf37` of `clinemm-fourth` with unrelated
modified `turn-abort-origin.ts` and `agent-runtime.ts` plus an untracked `TWL-TAC-01-C4` test.
On the operator-authorized checkout actually present, HEAD is `c36b6cab845e8775f67912e499dfb5f40d30684f`
on `main` and the tree is **clean** — the preparation-time dirt is absent. No foreign file was
touched, stashed, cleaned or reset. Admission was accepted only after checking the real relevant
premises below.

## Frozen prerequisites verified (SHA-256)

| Artifact | Declared | Observed |
| --- | --- | --- |
| `.factory/evidence/ACT-CLINEMM-AA-05-34-C2-READINESS-DELIVERY-AND-EXECUTABLE-EFFECTIVENESS-CLOSURE-01/w0/frozen-AA05-34-workload-ledger-108.json` | `bfe3fb9929478514a4e54635ed19d6373d0b4250518e4da55214521a6d477fad` | **matches** |
| `.factory/evidence/ACT-CLINEMM-AA-05-34-TASK-ADMISSION-AND-PREREQUISITE-FRICTION-REDUCTION-01/w0/workload-ledger.json` | `bfe3fb9929478514a4e54635ed19d6373d0b4250518e4da55214521a6d477fad` | **matches** |

AA-05-34 denominator stays frozen at **108**. No corpus row was added; no historical verdict was
reconstructed; AAR-02 remains deferred (not relabelled completed). ACE/AAR repairs left in place.
No prior evidence/model bytes were modified.

## Toolchain availability (observed, not assumed)

| Tool | Result |
| --- | --- |
| `bun` | NOT on the non-login shell PATH; present at `/opt/homebrew/bin/bun` and `~/.bun/bin/bun` |
| `bunx` | NOT on the non-login shell PATH; present at `/opt/homebrew/bin/bunx` and `~/.bun/bin/bunx` |
| `node` | NOT on the non-login shell PATH; present at `/opt/homebrew/bin/node` |
| `dafny` | `4.11.0` |
| vitest | `4.1.10` (via the workspace `node_modules` store) |

Consequence recorded honestly: the repository husky hooks call `bunx`, so a commit run with the
default PATH fails at `.husky/pre-commit:22` (`bunx: command not found`). The commit was made with
`env PATH=/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin git commit ...` so the normal hooks
(gitleaks secret scan, lint-staged, biome) actually ran. **No `--no-verify` bypass and no secret-scanner
exception was used.**

## Preflight SDK freshness

Preflight SDK freshness (`verify:sdk-artifact-freshness`, `@cline/core` declaration/runtime
evidence per C8-B1) was **NOT** established in this session. This is an explicit residual for W6:
stale ignored `@cline/core` output can hide typecheck failures, so the W6 gate verdicts below are
not claimed on that axis. See TERMINAL-REPORT.md.

## Execution environment notes (honest)

The host refused composed shell requests under task-scope ALL ("a composed form cannot establish the
workspace resource authority for its members"). Every measurement in this ACT was therefore taken
through single non-composed commands (for example `env -C apps/vscode <runner> ...`). This is a tool
constraint, not a product defect, and it did not change any observed product behavior.
