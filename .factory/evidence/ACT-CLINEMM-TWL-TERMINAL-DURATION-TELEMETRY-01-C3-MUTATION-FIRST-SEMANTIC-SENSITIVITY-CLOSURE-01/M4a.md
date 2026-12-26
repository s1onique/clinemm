# C3 mutation receipt — M4a (received-timing failure must not suppress a valid accepted Ledger report)

- ACT: ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01-C3-MUTATION-FIRST-SEMANTIC-SENSITIVITY-CLOSURE-01
- Entry HEAD/tree: 923482b38819bc8002f34eba4d71b1b434d639fd / 95dae02f96628a1f3e1d08ee479db7ca7971f032
- Subject seam: `apps/vscode/src/sdk/task-work-ledger/terminal-telemetry-report.ts` — `buildTerminalTelemetryReport` (real publication / report-building boundary)
- Witness: `apps/vscode/src/sdk/__tests__/terminal-telemetry-receiving-validation.c2.test.ts` — real coordinator terminal publication (D08) and real resolver + authentic Ledger binding (SYNTHETIC_REAL)
- Command: `/opt/homebrew/bin/bun run --cwd apps/vscode test:vitest src/sdk/__tests__/terminal-telemetry-receiving-validation.c2.test.ts --reporter=dot`

## Identity
- Original subject SHA-256 (`terminal-telemetry-report.ts`): 26c20e96eecfe10dbb5a1dc602bcf5d896bf3dfb6dea47d48727688a7814fc6f
- Mutant subject SHA-256:  7a8c817b864df3d3c1d5fc2a0960f76b27da02dca0a6e0c1dd0d7b60089e892c
- Restored subject SHA-256: 26c20e96eecfe10dbb5a1dc602bcf5d896bf3dfb6dea47d48727688a7814fc6f (byte-identical)

## Intended semantic fault
In `buildTerminalTelemetryReport`, add an early `return undefined` when the admitted received timing
degrades (`admittedTiming.duration === null`), so a malformed/unreadable timing SUPPRESSES the
otherwise valid accepted Ledger report instead of merely degrading its own timing component.

## Results
1. Clean baseline (same bytes): 12 passed / 12, exit 0.
2. Mutant applied: 5 failed | 7 passed (12), exit 1.
   - real resolver + authentic Ledger binding (R3a): `requireReport` received undefined — the Ledger report disappeared.
   - real terminal publication (D08, both malformed and missing-shape): `published.terminalTelemetryReport` was undefined (accepted row/outcome lost its report).
   - R3b resolver and the direct binder discriminator also lost the report.
3. Restored bytes + rerun: 12 passed / 12, exit 0.

Verdict: KILLED.
