# C3 mutation receipt — M5a (receiving-boundary duration conservation)

- ACT: ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01-C3-MUTATION-FIRST-SEMANTIC-SENSITIVITY-CLOSURE-01
- Entry HEAD/tree: 923482b38819bc8002f34eba4d71b1b434d639fd / 95dae02f96628a1f3e1d08ee479db7ca7971f032
- Subject seam: `apps/vscode/src/sdk/task-work-ledger/terminal-task-timing.ts` — `admittedReceivedDuration` (RECEIVING boundary)
- Witness: `apps/vscode/src/sdk/__tests__/terminal-telemetry-receiving-validation.c2.test.ts` (real binder/builder/resolver/publisher; synthetic adverse input, REAL production code — SYNTHETIC_REAL)
- Command: `/opt/homebrew/bin/bun run --cwd apps/vscode test:vitest src/sdk/__tests__/terminal-telemetry-receiving-validation.c2.test.ts --reporter=dot`

## Identity
- Original subject SHA-256: ff4a10b29c51a36801aeb0a8df65930ddd894ba15260c6266fdc2b01aedcc1bb
- Mutant subject SHA-256:   b77b534bda29b6e95bda75218a851ef4dece688949f9159b7791e1ef100bcd78
- Restored subject SHA-256: ff4a10b29c51a36801aeb0a8df65930ddd894ba15260c6266fdc2b01aedcc1bb (byte-identical to original)
- `git diff --stat` after restoration: empty (no residue)

## Intended semantic fault
In `admittedReceivedDuration`, replace the shared `validateDurationFields(durationRead.value)`
conservation authority with a receiving-side parse that checks only non-negative safe integers
and the coverage label, and therefore ADMITS a same-subject non-conserving duration
(elapsed 1, active 2 + waiting 0 + unknown 0).

## Results
1. Clean baseline (same bytes): 12 passed / 12, exit 0.
2. Mutant applied: 4 failed | 8 passed (12), exit 1.
   - `expect(bound.duration).toBeNull()` → received `{ elapsedMs: 1, activeMs: 2, waitingMs: 0, unknownMs: 0, coverage: "complete" }` (direct binder discriminator)
   - malformed/contradictory loop case: same false admission
   - real resolver + authentic Ledger binding: `report.taskTiming?.duration` non-null (false availability)
   - real terminal publication (D08): published report carried the non-conserving duration
3. Restored bytes + rerun: 12 passed / 12, exit 0.

Verdict: KILLED (semantic discrimination, not setup/type/import failure).
