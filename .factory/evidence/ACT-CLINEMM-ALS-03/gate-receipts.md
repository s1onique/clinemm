# ACT-CLINEMM-ALS-03 — Gate receipts (R01–R08)

Toolchain: `bun 1.3.14` at `/opt/homebrew/bin/bun`; test invocation
`cd apps/vscode && bunx vitest run --config vitest.config.ts <suite>`.

## Baseline (ENTRY_HEAD 3d94c7830, before any mutation)

| Suite | Observed | Note |
| --- | --- | --- |
| `completion-authority-elm-shadow02.test.ts` | 27/27 PASS | retired fixture; matches ALS-01 |
| `completion-authority-elm-real-provider01.test.ts` | 5/5 PASS | successor authority |
| `completion-authority-elm-authority-counter-dump01.test.ts` | 4 pass / 1 fail | pre-existing stale regex `prefix +` at ELAUTHORITY01.A |

The predecessor ALS-01 raw receipts (checksum-verified) record the same baseline
counts on the byte-identical seam. In-session baseline was re-observed on ENTRY_HEAD.

## After-state receipts (SUBJECT_HEAD fce81e9f6, committed subject)

Raw logs under `.factory/evidence/ACT-CLINEMM-ALS-03/raw/`:

| Receipt | Command | Exit | Result |
| --- | --- | --- | --- |
| `after-successor-vitest.log` | `bunx vitest run --config vitest.config.ts src/sdk/__tests__/completion-authority-elm-shadow-retirement01.test.ts` | 0 | 19/19 PASS |
| `after-real-provider01-vitest.log` | `... completion-authority-elm-real-provider01.test.ts` | 0 | 5/5 PASS (baseline retained) |
| `after-counter-dump01-vitest.log` | `... completion-authority-elm-authority-counter-dump01.test.ts` | 0 | 5/5 PASS (stale regex corrected) |
| `after-biome-lint.log` | `biome lint ... <two edited test files>` | 0 | Checked 2 files, no fixes |
| `after-extension-typecheck.log` | `cd apps/vscode && bun run check-types` | 0 | tsc + compat + webview all clean |
| `after-repository-hygiene.log` | `bun factory/scripts/check-repository-hygiene.ts` | 0 | PASS: 19168 tracked paths, 0 ephemeral root fixtures |

## Test-count accounting (old / current / new)

- original fixture cases: **27**
- retired fixture removed: 27 tests
- successor suite created: **19** tests
- real-provider01: 5 → 5 (unchanged)
- counter-dump01: 5 (4 pass) → 5 (5 pass)

Fewer tests alone is not reduced coverage: the per-case conservation map in
`summary.md` accounts for all 27 original cases (KEEP/MOVE/COVERED/RETIRE/
REPLACE_OBSOLETE_EXPECTATION) with a surviving witness or explicit rationale.

## Protected delta (R06)

`git diff --name-status ENTRY_HEAD SUBJECT_HEAD`:

```
M apps/vscode/src/sdk/__tests__/completion-authority-elm-authority-counter-dump01.test.ts
A apps/vscode/src/sdk/__tests__/completion-authority-elm-shadow-retirement01.test.ts
D apps/vscode/src/sdk/__tests__/completion-authority-elm-shadow02.test.ts
D apps/vscode/src/sdk/completion-authority-elm-shadow-runtime.ts
D apps/vscode/src/sdk/completion-authority-elm-shadow.ts
```

`git diff --exit-code ENTRY_HEAD SUBJECT_HEAD -- <protected paths>` (authority
runtime + host, replay family, SdkController, continuation-cardinality-authority,
dogfood-* files, extension.ts, registry.ts, package.json, apps/vscode/elm):
**empty (PROTECTED_IDENTICAL)**.
