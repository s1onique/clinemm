# ACT-CLINEMM-AA-02 — W3 executed gates and exit codes

Toolchain: Bun (PATH `/opt/homebrew/bin`, `$HOME/.bun/bin`), Node v26.0.0,
vitest v4.1.10 from `apps/vscode/node_modules/.bin/vitest`.

| # | Gate | Command | Result | Exit |
| --- | --- | --- | --- | --- |
| 1 | W1 witness | `cd apps/vscode && ./node_modules/.bin/vitest run --config vitest.config.ts "src/sdk/__tests__/act-clinemm-aa-02.passive-evidence-approval-recon.test.ts"` | 6 passed / 0 failed | 0 (`raw/02-witness-vitest.txt`) |
| 2 | AA/HAA focused regressions | same, `"act-clinemm-aa-02…"` `"act-clinemm-vtk-aa-01.auto-approval-authority.test.ts"` `"act-clinemm-haa-01-c1.approval-revision-dispatch-correspondence.host.test.ts"` | 20 passed / 0 failed (3 files) | 0 (`raw/03-focused-aa-haa-regressions.txt`) |
| 3 | Out-of-workspace regression | same, `"act-clinemm-vtk-aa-01-c3-c2.e01a-executor-witness.test.ts"` | 25 passed / 0 failed | 0 (`raw/04-e01a-out-of-workspace-regression.txt`) |
| 4 | Repository hygiene | `bun factory/scripts/check-repository-hygiene.ts` | PASS: 22912 tracked paths, 0 ephemeral root fixtures | 0 (`raw/05-repository-hygiene.txt`) |
| 5 | Extension typecheck | `cd apps/vscode && bun x tsc --noEmit -p tsconfig.json` | no type errors | 0 (`raw/06-extension-typecheck.txt`, `TSC_EXIT=0`) |
| 6 | Predecessor custody | `shasum -a 256 -c` over each predecessor `SHA[ -]256SUMS` | all OK, 0 mismatch | 0 (`raw/01a..01e`) |
| 7 | Subject diff review | `git show --stat HEAD` | 1 file, +243 (witness test only); production delta NONE | — (`raw/07-subject-diff-review.txt`) |

Notes:

- Gates 4/5 were executed in the concurrent-dirty state (unrelated TDP-01-C1
  dirt preserved untouched — see `admission.md`); both still passed.
- No lint/format gate was run beyond the repository pre-commit hook
  (`biome check --write --staged`, `gitleaks`), which passed on commit
  `d0f4a3bdf`.
- Authorization conservation is carried by the control cases in the witness
  (positive in-workspace ALLOW; negative no-override ASK; protected explicit-DENY)
  plus the incumbent `e01a` out-of-workspace witness (25/25) and
  `haa-01-c1` (7/7).
- No formal (Dafny) qualification was executed: W2 changed no pure
  decision/projection contract.
- Dispatch non-admission on ASK is covered by `e01a` P14-A/C and the witness's
  `approved=false` decisions.
