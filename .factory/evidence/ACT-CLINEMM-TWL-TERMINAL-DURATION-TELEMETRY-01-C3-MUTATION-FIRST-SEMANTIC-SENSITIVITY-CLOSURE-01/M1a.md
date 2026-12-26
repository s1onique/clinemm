# C3 mutation receipt — M1a (source observation identity admission)

- ACT: ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01-C3-MUTATION-FIRST-SEMANTIC-SENSITIVITY-CLOSURE-01
- Entry HEAD/tree: 923482b38819bc8002f34eba4d71b1b434d639fd / 95dae02f96628a1f3e1d08ee479db7ca7971f032
- Subject seam: `apps/vscode/src/sdk/task-work-ledger/terminal-task-timing.ts` — `observationIsBoundToSubject` (PRODUCER/source capture boundary)
- Witness: `apps/vscode/src/sdk/task-work-ledger/terminal-task-timing.test.ts` — "ACT-…-C1 R1 — captureTerminalTaskTiming SUBJECT BINDING" (actual `captureTerminalTaskTiming`; SYNTHETIC_REAL)
- Command: `/opt/homebrew/bin/bun run --cwd apps/vscode test:vitest src/sdk/task-work-ledger/terminal-task-timing.test.ts --reporter=dot`

## Identity
- Original subject SHA-256: ff4a10b29c51a36801aeb0a8df65930ddd894ba15260c6266fdc2b01aedcc1bb
- Mutant subject SHA-256:   f89fc745848f8ae391f30f5a3b0693c9f693ce926591a882e4dcfa122492ca5f
- Restored subject SHA-256: ff4a10b29c51a36801aeb0a8df65930ddd894ba15260c6266fdc2b01aedcc1bb (byte-identical)

## Intended semantic fault
In `observationIsBoundToSubject`, replace the canonical subject comparison with an unconditional
`return true`, so a FOREIGN source observation (subjectTaskId "B" for requested "A") contributes its
task-start anchor and duration to A.

## Results
1. Clean baseline (same bytes): 23 passed / 23, exit 0.
2. Mutant applied: 3 failed | 20 passed (23), exit 1.
   - `rejects a FOREIGN observation (source id != requested subject) — both components`:
     `timing.taskStartedAt` was `"1970-01-01T00:00:01.000Z"` instead of null.
   - `rejects a mismatched source id even when the nested duration names the requested subject`:
     same foreign anchor leak.
   - `a trimmed-but-otherwise-identical subject is still bound; a case-folded one is NOT`:
     case-folded foreign observation contributed an anchor.
3. Restored bytes + rerun: 23 passed / 23, exit 0.

Verdict: KILLED.
