# ACT-CLINEMM-ALS-01 — gate receipts

All commands run from the repository root unless noted. `bun` was resolved explicitly via
`PATH=/opt/homebrew/bin:$PATH` (bun 1.3.14, node v26.0.0) because neither binary is on the
default shell PATH.

SUBJECT_HEAD = `82e76a772ee253fdb5ba21c2f52425d10bd19eee`
SUBJECT_TREE = `edd1fb57648f5eef3d59e03afd3d057321c377a2`
(identical to ENTRY_HEAD/ENTRY_TREE; no source or test change)

| Gate | Command | Exit | Result | Raw log |
| --- | --- | --- | --- | --- |
| G01 identity | `git rev-parse HEAD HEAD^{tree}`; `git status --porcelain=v1`; `git stash list` | 0 | clean tracked tree; empty stash list | `raw/g01-identity.txt` |
| G02/G03/G05 (candidate fixture) | `cd apps/vscode && bunx vitest run --config vitest.config.ts src/sdk/__tests__/completion-authority-elm-shadow02.test.ts` | 0 | 1 file, 27 tests PASS | `raw/g02-g05-shadow02-vitest.log` |
| G02/G03/G05 (successor authority) | `cd apps/vscode && bunx vitest run --config vitest.config.ts src/sdk/__tests__/completion-authority-elm-real-provider01.test.ts` | 0 | 1 file, 5 tests PASS | `raw/g02-real-provider01-vitest.log` |
| G06 pre-existing defect (not ACT-owned) | `cd apps/vscode && bunx vitest run --config vitest.config.ts src/sdk/__tests__/completion-authority-elm-authority-counter-dump01.test.ts` | 1 | 1 failed / 4 passed — stale regex expects `DumpCompletionAuthorityElmAuthority\s*:\s*prefix\s*\+` while `registry.ts:220` uses a template literal; PRE-EXISTING on clean ENTRY_HEAD | `raw/g06-preexisting-counter-dump01-vitest.log` |
| G06 extension typecheck | `cd apps/vscode && bun run check-types` (protos + tsc --noEmit + compat + webview) | 0 | PASS | `raw/g06-extension-typecheck.log` |
| G06 repository hygiene | `bun run verify:repository-hygiene` | 0 | PASS: 19113 tracked paths, 0 ephemeral root fixtures | `raw/g06-repository-hygiene.log` |

Structural probes (non-executable, labelled STRUCTURAL):

- `grep -rn 'completion-authority-elm-shadow'` over `apps`, `sdk`, `scripts`, `evals`
  (excluding `node_modules`, `.git`) — only comments in `dogfood-diagnostic-profile.ts`,
  `continuation-cardinality-authority.ts`, `completion-authority-elm-authority-runtime.ts`,
  `completion-authority-elm-authority-runtime-host.ts`; the sole importer is
  `__tests__/completion-authority-elm-shadow02.test.ts`.
- `grep -rn 'completion-authority-elm-shadow-runtime'` — no importer; only docstrings and
  the `fs.existsSync` assertion at `completion-authority-elm-shadow02.test.ts:692`.
- `git log --oneline -- apps/vscode/src/sdk/completion-authority-elm-shadow*.ts` —
  `167f5ca8d` (upstream merge) over `0b7da0cee` (DEFAULT01 production-wiring removal).
- No production file, config default, env flag, generated asset or protected stash was
  modified; `git status --porcelain=v1` shows only the new evidence/ACT/ledger artefacts.
