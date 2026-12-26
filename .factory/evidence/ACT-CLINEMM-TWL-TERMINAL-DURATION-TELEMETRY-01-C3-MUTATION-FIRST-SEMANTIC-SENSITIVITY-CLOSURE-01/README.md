# ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01-C3 — evidence index

ACT: `ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01-C3-MUTATION-FIRST-SEMANTIC-SENSITIVITY-CLOSURE-01`
Type: execution-first, mutation-only qualification. Predecessor: C2 (D2). Whole-epic D1 promotion is NOT claimed.

Disposition: **D1 — TWL_TERMINAL_DURATION_TELEMETRY_C3_NINE_SEMANTIC_MUTATION_CLASSES_SOURCE_QUALIFIED**
(MATRIX ONLY; not D1 for C2 or the whole telemetry epic).

## W0 — custody

- Repository: `s1onique/clinemm`; origin `git@github.com:s1onique/clinemm.git`; branch `main`;
  reviewed root `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm`.
- ENTRY_HEAD `923482b38819bc8002f34eba4d71b1b434d639fd`, tree `95dae02f96628a1f3e1d08ee479db7ca7971f032`;
  clean worktree at entry; 2 protected stashes (`daf01-wip`, `WIP on main: b2bf0c6c1 …`) and 14 prunable
  `/private/tmp` worktrees present and left untouched.
- C2 final `567fe5d17633a1d72729ee624b0c94f41c768e84` is NOT a Git ancestor of ENTRY_HEAD (exact integrated
  custody is carried by the unchanged C2 subject bytes: `terminal-telemetry-receiving-validation.c2.test.ts`
  sha256 `3c43b07ef5550cba183d470d819ecf39e29cf32093223ca1d2d8aae2d078e53c`, identical to the C2 review).
- Predecessor C1/C2 evidence and original ACT evidence untouched.

## Production subject identity (unchanged by this ACT)

| Path | sha256 |
| --- | --- |
| `apps/vscode/src/sdk/task-work-ledger/terminal-task-timing.ts` | `ff4a10b29c51a36801aeb0a8df65930ddd894ba15260c6266fdc2b01aedcc1bb` |
| `apps/vscode/src/sdk/task-work-ledger/terminal-telemetry-report.ts` | `26c20e96eecfe10dbb5a1dc602bcf5d896bf3dfb6dea47d48727688a7814fc6f` |
| `apps/vscode/src/sdk/task-work-ledger/session-host.ts` | `045fe43fe14833143666cbb26317d2fccf5ba4c019415e8f83fbfed183bb6349` |

PRODUCTION_DELTA = NONE. Model delta = NONE. One permanent narrow TEST was added (see M3b):
`apps/vscode/src/sdk/__tests__/terminal-telemetry-timing-immutability.c3.test.ts`.

## W1 — nine-class semantic mutation matrix (KILLED = 9/9)

Every mutation was applied to the ACTUAL production source, executed against the exact discriminator, and
restored byte-for-byte before the next class. Command shape (bun at `/opt/homebrew/bin/bun`):
`bun run --cwd apps/vscode test:vitest <file> --reporter=dot`.

| # | Class | Production seam | Witness (tests) | Original → mutant → restored sha256 | Clean | Mutant (semantic RED) | Restored | Verdict | Receipt |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | M5a | `terminal-task-timing.ts` `admittedReceivedDuration` | C2 receiving-validation (12) | ff4a10b2 → b77b534b → ff4a10b2 | 12 pass | 4 failed/8 pass, exit 1 (`bound.duration` non-null for elapsed=1/active=2; resolver + D08 false availability) | 12 pass | KILLED | `M5a.md` |
| 2 | M5b | `terminal-task-timing.ts` `admittedReceivedDuration` | C2 receiving-validation (12) | ff4a10b2 → 73060f73 → ff4a10b2 | 12 pass | 1 failed/11 pass, exit 1 (`available`+`coverage:"partial"` admitted) | 12 pass | KILLED | `M5b.md` |
| 3 | M1a | `terminal-task-timing.ts` `observationIsBoundToSubject` | `terminal-task-timing.test.ts` (23) | ff4a10b2 → f89fc745 → ff4a10b2 | 23 pass | 3 failed/20 pass, exit 1 (foreign anchor/duration leaked to A) | 23 pass | KILLED | `M1a.md` |
| 4 | M1b | `terminal-task-timing.ts` `admitReceivedTaskTimingForSubject` | C1 resolver conservation (3) | ff4a10b2 → b8cfae4a → ff4a10b2 | 3 pass | 1 failed/2 pass, exit 1 (foreign duration attached to A; same-subject control passed) | 3 pass | KILLED | `M1b.md` |
| 5 | M2 | `terminal-task-timing.ts` `validateDurationFields` (producer) | `terminal-task-timing.test.ts` (23) | ff4a10b2 → fe177821 → ff4a10b2 | 23 pass | 1 failed/22 pass, exit 1 (non-conserving snapshot admitted by projector) | 23 pass | KILLED | `M2.md` |
| 6 | M3a | `terminal-task-timing.ts` `projectTerminalTaskTiming` | `terminal-task-timing.test.ts` (23) D09 | ff4a10b2 → fb87641e → ff4a10b2 | 23 pass | 6 failed/17 pass, exit 1 (elapsed -3600000 from backward anchors; exact split shifted) | 23 pass | KILLED | `M3a.md` |
| 7 | M4a | `terminal-telemetry-report.ts` `buildTerminalTelemetryReport` | C2 receiving-validation D08 (12) | 26c20e96 → 7a8c817b → 26c20e96 | 12 pass | 5 failed/7 pass, exit 1 (`published.terminalTelemetryReport` undefined) | 12 pass | KILLED | `M4a.md` |
| 8 | M4b | `terminal-telemetry-report.ts` `buildTerminalTelemetryReport` disabled | `terminal-telemetry-report.test.ts` (11) | 26c20e96 → 7a506568 → 26c20e96 | 11 pass | 1 failed/10 pass, exit 1 (footer returned despite positively disabled TWL) | 11 pass | KILLED | `M4b.md` |
| 9 | M3b | `session-host.ts` `resolveTerminalTelemetryReportForSession` | NEW `terminal-telemetry-timing-immutability.c3.test.ts` (1) | 045fe43f → 417ff94e → 045fe43f | 1 pass | 1 failed/1, exit 1 (captured 2027 anchor replaced by fresh `new Date()`) | 1 pass | KILLED | `M3b.md` |

Evidence class: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM. Not LIVE.

## W2 — final affected baseline and gates

- `bun run --cwd apps/vscode test:vitest src/sdk/__tests__/terminal-telemetry src/sdk/task-work-ledger/terminal --reporter=dot`
  → **10 files, 95 passed**, exit 0 (was 9 files / 94 before the new M3b witness).
- QUALIFYING/FINAL HEAD/tree and the remaining gate receipts are appended in the delivery commit.

## C4 residuals (NOT claimed here)

D02/D03/D05/D06/D10/D11/D12/D13 residual correspondence (only the narrow M3b D11/D12 witness credited),
unresolved D14, webview terminal-footer consumer, copy/export, persistence/restore breadth, provider/model
isolation, and the epic-wide native mandatory CQ/formal applicability graph. Whole-epic production
qualification remains HOLD. No VSIX build/package/install, activation, dogfood, live deployment or remote push.
