# C3 mutation receipt — M3a (elapsed is the OBS05 duration, never inferred from UTC wall anchors)

- ACT: ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01-C3-MUTATION-FIRST-SEMANTIC-SENSITIVITY-CLOSURE-01
- Entry HEAD/tree: 923482b38819bc8002f34eba4d71b1b434d639fd / 95dae02f96628a1f3e1d08ee479db7ca7971f032
- Subject seam: `apps/vscode/src/sdk/task-work-ledger/terminal-task-timing.ts` — `projectTerminalTaskTiming` (PURE projector consumed by the actual `captureTerminalTaskTiming`)
- Witness: `apps/vscode/src/sdk/task-work-ledger/terminal-task-timing.test.ts` — "captureTerminalTaskTiming — capture once, fail closed (T1/T5) > preserves truthful nonmonotone UTC anchors and leaves OBS05 duration unchanged (D09)" plus the exact-split projector/writer witnesses (SYNTHETIC_REAL)
- Command: `/opt/homebrew/bin/bun run --cwd apps/vscode test:vitest src/sdk/task-work-ledger/terminal-task-timing.test.ts --reporter=dot`

## Identity
- Original subject SHA-256: ff4a10b29c51a36801aeb0a8df65930ddd894ba15260c6266fdc2b01aedcc1bb
- Mutant subject SHA-256:   fb87641ec3e30a6feea55a71885a7dd29f2353da38f8c7bb361e746226cb42fe
- Restored subject SHA-256: ff4a10b29c51a36801aeb0a8df65930ddd894ba15260c6266fdc2b01aedcc1bb (byte-identical)

## Intended semantic fault
In `projectTerminalTaskTiming`, replace the validated OBS05 `elapsedMs` with
`reportCapturedAtMs - taskStartedAtMs` whenever both UTC anchors are present, so elapsed is
INFERRED from the wall-anchor difference instead of the observed monotonic OBS05 accounting.

## Results
1. Clean baseline (same bytes): 23 passed / 23, exit 0.
2. Mutant applied: 6 failed | 17 passed (23), exit 1.
   - D09 nonmonotone (backward-stepped) wall clock: `timing.duration` received
     `{ elapsedMs: -3600000, activeMs: 11000, waitingMs: 5000, unknownMs: 0, coverage: "complete" }`
     instead of the observed `elapsedMs: 16000`.
   - exact-split projector/rendering witnesses: `elapsedMs: 20000` from anchor difference instead of 16000;
     partial observation elapsed replaced with 0; binder rejected the now non-conserving snapshot.
3. Restored bytes + rerun: 23 passed / 23, exit 0.

Verdict: KILLED (wall-difference inference observed; monotone/backward anchors discriminated).
