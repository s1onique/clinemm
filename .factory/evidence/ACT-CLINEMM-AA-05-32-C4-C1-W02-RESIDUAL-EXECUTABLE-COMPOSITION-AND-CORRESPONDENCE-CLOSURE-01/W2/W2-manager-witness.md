# W2 — B09 / B10 at manager level (SYNTHETIC_REAL)

New additive witness: `apps/vscode/src/sdk/aa0532c4c1.w02-residual-manager.witness.test.ts`

Evidence class: **SYNTHETIC_REAL** — a genuine `CommandJobManager`, the documented test-only
`spawnFactory` supervisor seam, and an in-test fixture `sandboxBackendResolver` (the admitted DI seam
used by `command-job-manager.sandbox-integration.test.ts`). The sandbox is NOT disabled
(`CLINEMM_EXPERIMENTAL_SANDBOX=seatbelt` in the test); the fixture supervisor never spawns an OS
process; the fixture backend performs no containment. `NATIVE_ENFORCEMENT=NOT_EXECUTED`.

Run: `/opt/homebrew/bin/node apps/vscode/node_modules/vitest/dist/cli.js run --root apps/vscode src/sdk/aa0532c4c1.w02-residual-manager.witness.test.ts`
→ `Test Files 1 passed (1) / Tests 2 passed (2)`.

## B09 — terminal eviction (cap = 1)

manager `maxTerminalJobs: 1`; two independently identifiable fixture jobs A, B; terminal lifecycle
resolved through the NORMAL manager transition (`manager.cancel` → `terminateTree` resolves the
fixture exit promise → `finalize`). Observed:
- independent fixture-launch count (spawnFactory entry) = 2; `a.jobId !== b.jobId`;
- A evicted: `manager.status({jobId:A})` → `{ok:false, code:"unknown_job"}`;
- B retained: `manager.status({jobId:B})` → `{ok:true, snapshot.state:"cancelled"}`;
- compact receipt present for A (`terminalReceipts` has A), recorded through the production
  `recordTerminalReceiptFromLifecycle` body (the same function `SdkController.handleCommandJobLifecycle`
  calls for `command_job_terminal_committed`);
- real `createCommandStatusTool` with the real coordinator, invoking owner context `sessionId=SESSION`:
  payload `{ok:true, observation:"evicted_receipt", outputRetained:false, state:"cancelled", stdout:"",
  stderr:"", outputTruncated:false}` — NO fabricated bytes;
- FOREIGN observer (invoking session ≠ resolved owner session) → `ok:false` (withheld);
- ABSENT receipt (`cmd_absent_aa0532c4c1`) → `ok:false` (no fabricated receipt).

## B10 — repeated reads of a retained terminal job

manager `maxTerminalJobs: 4`; one fixture job with a nonempty stream fixture payload
(`AA0532C4C1-B10-PAYLOAD`); three `manager.status` reads after the normal cancel transition.
Observed: all three reads identical on `state` / `stdout` / `exitCode`; independent `spawnFactory`
call-through counter stays 1 across all reads (no launch, no write, no new authority).

## Incumbent baseline (recorded honestly, not caused by this ACT)

`/opt/homebrew/bin/node … vitest run --root apps/vscode src/sdk/__tests__/held-terminal-eviction-conservation01.htec01.test.ts`
→ `Tests 2 failed | 9 passed`. Two PRE-EXISTING failures at HEAD 9b86bbb8 before any ACT change
(foreign-observer context session in the RED→GREEN test; the 129th receipt recorded instead of
`at_capacity`). No production edit was made; the native B09/B10 limitation from parent C4 is NOT
erased — this ACT qualifies the manager transition and consumer at SOURCE level.
