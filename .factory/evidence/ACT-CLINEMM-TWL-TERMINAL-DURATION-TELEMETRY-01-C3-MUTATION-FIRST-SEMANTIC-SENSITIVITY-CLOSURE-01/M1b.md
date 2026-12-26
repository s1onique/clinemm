# C3 mutation receipt — M1b (receiving report subject admission)

- ACT: ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01-C3-MUTATION-FIRST-SEMANTIC-SENSITIVITY-CLOSURE-01
- Entry HEAD/tree: 923482b38819bc8002f34eba4d71b1b434d639fd / 95dae02f96628a1f3e1d08ee479db7ca7971f032
- Subject seam: `apps/vscode/src/sdk/task-work-ledger/terminal-task-timing.ts` — `admitReceivedTaskTimingForSubject` (RECEIVING report-boundary subject admission)
- Witness: `apps/vscode/src/sdk/__tests__/terminal-telemetry-resolver-subject-conservation.c1.test.ts` — actual `resolveTerminalTelemetryReportForSession` with an authentic Ledger binding; synthetic FOREIGN timing snapshot B for subject A; same-subject positive control (SYNTHETIC_REAL)
- Command: `/opt/homebrew/bin/bun run --cwd apps/vscode test:vitest src/sdk/__tests__/terminal-telemetry-resolver-subject-conservation.c1.test.ts --reporter=dot`

## Identity
- Original subject SHA-256: ff4a10b29c51a36801aeb0a8df65930ddd894ba15260c6266fdc2b01aedcc1bb
- Mutant subject SHA-256:   b8cfae4aa8b90f7753fd76273279b642947a947c82f61d3dd6bf98914223d70f
- Restored subject SHA-256: ff4a10b29c51a36801aeb0a8df65930ddd894ba15260c6266fdc2b01aedcc1bb (byte-identical)

## Intended semantic fault
In `admitReceivedTaskTimingForSubject`, drop the `canonicalSubjectIdentity(declared.value) !== canonicalSubject`
comparison from the rejection guard so a timing that DECLARES a foreign subject is still admitted under the
report's canonical subject A (its anchors and duration attributed to A).

## Results
1. Clean baseline (same bytes): 3 passed / 3, exit 0.
2. Mutant applied: 1 failed | 2 passed (3), exit 1.
   - `does not attach a FOREIGN timing snapshot to subject A's report`:
     `report.taskTiming?.duration` received `{ elapsedMs: 16000, activeMs: 11000, waitingMs: 5000, unknownMs: 0, coverage: "complete" }` instead of null.
   - SAME-subject positive control and absent-timing control still passed.
3. Restored bytes + rerun: 3 passed / 3, exit 0.

Verdict: KILLED.
