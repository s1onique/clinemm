# C3 mutation receipt — M4b (positively disabled TWL publishes nothing)

- ACT: ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01-C3-MUTATION-FIRST-SEMANTIC-SENSITIVITY-CLOSURE-01
- Entry HEAD/tree: 923482b38819bc8002f34eba4d71b1b434d639fd / 95dae02f96628a1f3e1d08ee479db7ca7971f032
- Subject seam: `apps/vscode/src/sdk/task-work-ledger/terminal-telemetry-report.ts` — `buildTerminalTelemetryReport` disabled branch (the builder fed by the disabled resolver `resolveTerminalTelemetryAvailability`)
- Witness: `apps/vscode/src/sdk/task-work-ledger/terminal-telemetry-report.test.ts` — "resolveTerminalTelemetryAvailability (consumer boundary) > attaches NOTHING when TWL is positively disabled" (real resolver + real builder; SYNTHETIC_REAL)
- Command: `/opt/homebrew/bin/bun run --cwd apps/vscode test:vitest src/sdk/task-work-ledger/terminal-telemetry-report.test.ts --reporter=dot`

## Identity
- Original subject SHA-256 (`terminal-telemetry-report.ts`): 26c20e96eecfe10dbb5a1dc602bcf5d896bf3dfb6dea47d48727688a7814fc6f
- Mutant subject SHA-256:  7a5065688305485a507736561ea0c39954c826bdcdd5849e4d0cf0c3db716c7f
- Restored subject SHA-256: 26c20e96eecfe10dbb5a1dc602bcf5d896bf3dfb6dea47d48727688a7814fc6f (byte-identical)

## Intended semantic fault
In `buildTerminalTelemetryReport`, replace the `disabled → undefined` early return with an
`unavailable` report carrying the footer heading and timing, so a POSITIVELY DISABLED TWL publishes
a footer/structured report instead of nothing.

## Results
1. Clean baseline (same bytes): 11 passed / 11, exit 0.
2. Mutant applied: 1 failed | 10 passed (11), exit 1.
   - `attaches NOTHING when TWL is positively disabled`:
     `buildTerminalTelemetryReport(availability)` returned a structured report whose markdown contains
     the `**Ledger telemetry**` footer heading instead of `undefined`.
3. Restored bytes + rerun: 11 passed / 11, exit 0.

Verdict: KILLED.
