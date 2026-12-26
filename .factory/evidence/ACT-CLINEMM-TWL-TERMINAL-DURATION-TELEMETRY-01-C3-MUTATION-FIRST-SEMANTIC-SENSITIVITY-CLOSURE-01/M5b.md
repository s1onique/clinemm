# C3 mutation receipt — M5b (receiving shape/availability consistency)

- ACT: ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01-C3-MUTATION-FIRST-SEMANTIC-SENSITIVITY-CLOSURE-01
- Entry HEAD/tree: 923482b38819bc8002f34eba4d71b1b434d639fd / 95dae02f96628a1f3e1d08ee479db7ca7971f032
- Subject seam: `apps/vscode/src/sdk/task-work-ledger/terminal-task-timing.ts` — `admittedReceivedDuration` (availability/coverage correspondence)
- Witness: `apps/vscode/src/sdk/__tests__/terminal-telemetry-receiving-validation.c2.test.ts` (real binder/builder/resolver/publisher; SYNTHETIC_REAL)
- Command: `/opt/homebrew/bin/bun run --cwd apps/vscode test:vitest src/sdk/__tests__/terminal-telemetry-receiving-validation.c2.test.ts --reporter=dot`

## Identity
- Original subject SHA-256: ff4a10b29c51a36801aeb0a8df65930ddd894ba15260c6266fdc2b01aedcc1bb
- Mutant subject SHA-256:   73060f73634f7860d913d5be7096402389492f8e560c24f07fb831c337447c89
- Restored subject SHA-256: ff4a10b29c51a36801aeb0a8df65930ddd894ba15260c6266fdc2b01aedcc1bb (byte-identical)
- `git diff --stat` after restoration: unchanged (no residue)

## Intended semantic fault
In `admittedReceivedDuration`, replace the availability⇔coverage correspondence checks with an
unconditional `{ durationAvailability: availability, duration: validated }`, so a received claim
`available` carrying `coverage: "partial"` (and the converse) is admitted instead of degrading to
explicit unavailability.

## Results
1. Clean baseline (same bytes): 12 passed / 12, exit 0.
2. Mutant applied: 1 failed | 11 passed (12), exit 1.
   - `rejects every non-conserving / malformed / contradictory received duration`:
     `expect(bound.duration).toBeNull()` received `{ elapsedMs: 16000, activeMs: 11000, waitingMs: 5000, unknownMs: 0, coverage: "partial" }`
     for the `available`+`partial` contradiction.
3. Restored bytes + rerun: 12 passed / 12, exit 0.

Verdict: KILLED (semantic contradiction admission, not setup/type/import failure).
