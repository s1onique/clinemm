# C3 mutation receipt — M3b (replay/republication uses the immutable captured timing)

- ACT: ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01-C3-MUTATION-FIRST-SEMANTIC-SENSITIVITY-CLOSURE-01
- Entry HEAD/tree: 923482b38819bc8002f34eba4d71b1b434d639fd / 95dae02f96628a1f3e1d08ee479db7ca7971f032
- Subject seam: `apps/vscode/src/sdk/task-work-ledger/session-host.ts` — `resolveTerminalTelemetryReportForSession` (the actual REPLAY/REUSE boundary that consumes a previously captured timing value)
- Witness (narrow D11/D12 discriminator added in this ACT): `apps/vscode/src/sdk/__tests__/terminal-telemetry-timing-immutability.c3.test.ts` — real OBS05 tracker + `captureTerminalTaskTimingForTracker` (wall clock read once), authentic Ledger binding, real resolver; persisted timing JSON round-tripped, system wall clock moved to 2030 before replay (SYNTHETIC_REAL / REAL_PRODUCTION_SEAM; not LIVE)
- Command: `/opt/homebrew/bin/bun run --cwd apps/vscode test:vitest src/sdk/__tests__/terminal-telemetry-timing-immutability.c3.test.ts --reporter=dot`

## Identity
- Original subject SHA-256 (`session-host.ts`): 045fe43fe14833143666cbb26317d2fccf5ba4c019415e8f83fbfed183bb6349
- Mutant subject SHA-256:  417ff94e96b9c0bc56dab1fcdca835fd914d001903d0f9f2db344cefef54cc7e
- Restored subject SHA-256: 045fe43fe14833143666cbb26317d2fccf5ba4c019415e8f83fbfed183bb6349 (byte-identical)
- Other C3 subjects re-verified byte-identical at restoration:
  terminal-task-timing.ts ff4a10b29c51a36801aeb0a8df65930ddd894ba15260c6266fdc2b01aedcc1bb,
  terminal-telemetry-report.ts 26c20e96eecfe10dbb5a1dc602bcf5d896bf3dfb6dea47d48727688a7814fc6f.

## Intended semantic fault
In `resolveTerminalTelemetryReportForSession`, after binding the received timing, REPLACE the
previously captured `reportCapturedAt` anchor with a freshly sampled `new Date().toISOString()`,
so every resolution/replay re-samples a clock instead of using the immutable captured observation.

## Results
1. Clean baseline of the focused witness (same bytes): 1 passed / 1, exit 0.
2. Mutant applied: 1 failed / 1, exit 1.
   - `expect(accepted.taskTiming?.reportCapturedAt).toBe("2027-01-15T08:00:20.000Z")` received
     `"2026-12-26T14:59:13.428Z"` — the captured 2027 anchors were REPLACED by the resolver's fresh
     wall-clock sample instead of the immutable captured value (so the persisted bytes and the
     original anchor are not reproduced).
3. Restored bytes + rerun: 1 passed / 1, exit 0.

Verdict: KILLED.
Note: the mutant resampled on EVERY resolution (including the first), so the witness failed at the
first anchor assertion rather than only at the post-2026-2030 replay assertion; the observed fault
is the replacement of the previously captured timing at the actual reuse boundary. The witness ALSO
asserts old-bytes stability and no new capture clock read on replay, which a narrower
replay-only-resample mutant would fail at.
