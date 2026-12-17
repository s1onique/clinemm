# ACT-CLINEMM-VTK-BWA-02 — W1/W2 Experiment Matrix

All witnesses run the REAL production seam: real `createVscodeRunCommandsTool`
(`backgroundExec` mode) + real `CommandJobManager` + real
`BackgroundNotifyCoordinator` + real `createCommandStatusTool`, with a
deterministic `spawnFactory` supervisor whose exit is resolved by the test.
Witness file:
`apps/vscode/src/sdk/__tests__/structured-command-wait-authority02.bwa02.w1.test.ts`.

Command used (bun 1.4.4, vitest 4.1.10):
`cd apps/vscode && PATH=$HOME/.bun/bin:$PATH bun x vitest run --config vitest.config.ts src/sdk/__tests__/structured-command-wait-authority02.bwa02.w1.test.ts`

## W1 baseline (unchanged subject, `w1-red.log`)

| Arm | Scenario (unchanged subject) | Observed | Result |
| --- | --- | --- | --- |
| R01 | ordinary invocation (`backgroundExec`, wait budget 50 ms, supervisor exceeds it) with host join mode `"join"` requested | tool settled at the soft budget with running envelope (option ignored) | **RED** — `expected true to be false` on "invocation stays pending across soft wait budget" |
| R02 | same duration, explicit detached `notifyOnCompletion: true` | running envelope + jobId `cmd_*` | PASS (positive control) |
| R03 | explicit `command_status({jobId, awaitTerminal: true})` on owned job | pending until terminal, then terminal snapshot with stdout | PASS |
| R04 | invocation terminalizes before threshold | inline terminal result + `[command-job-id]` | PASS |
| R05 | cancellation across threshold (join mode requested) | settled with running envelope at budget (option ignored) | **RED** (same policy assertion) |
| R06 | two independent invocations | distinct `cmd_*` identities, both terminal results | PASS |

Baseline: `2 failed | 4 passed (6)` (receipt `receipts/w1-red.log`).

## W2 post-change (`w1-green.log`)

`bun x vitest run ... structured-command-wait-authority02.bwa02.w1.test.ts`
→ `6 passed (6)`.

| Arm | Observed after bounded implementation | Result |
| --- | --- | --- |
| R01 | invocation stayed pending across the 50 ms soft budget; exit resolved later produced inline terminal stdout + `[command-job-id] cmd_*`; `spawned.length === 1`; no running envelope | GREEN |
| R02 | explicit `notifyOnCompletion: true` still returns running envelope + `cmd_*` identity | GREEN |
| R03 | `command_status(awaitTerminal: true)` unchanged (pending → terminal snapshot) | GREEN |
| R04 | fast path inline terminal unchanged | GREEN |
| R05 | pending at threshold; `manager.cancel` produced truthful cancelled result (`success:false`, `Command was cancelled`), single settlement, manager snapshot state `cancelled`, one launch | GREEN |
| R06 | distinct identities, independent completion | GREEN |

Bounded implementation: optional host option
`backgroundJoinMode?: "yield" | "join"` on `VscodeRunCommandsToolOptions`
(default `"yield"` = unchanged incumbent policy) and pass-through in
`VscodeExtraToolsOptions` (`vscode-runtime-builder.ts`) with transport ceiling
`bashTimeoutMs = DEFAULT_EXECUTION_DEADLINE_MS + 60_000` when `"join"`.
In `backgroundExec`, when `backgroundJoinMode === "join"` and
`notifyOnCompletion !== true` and `start.state === "running"`, the tool awaits
`manager.awaitTerminal({ jobId: start.jobId })` (existing HOBA
`terminalTransitionPromise`) and projects the terminal snapshot onto the same
`start` identity before the incumbent terminal-result path. Abort ownership is
not released. No new schema/wire field.

## Targeted regression run (`w2-targeted-tests.log`)

- `asynchronous-command-affordance01.aca01.test.ts`: 7 passed.
- `vscode-run-commands-tool.test.ts`: 47 passed.
- BWA-02 witness: 6 passed.
- `vscode-run-commands-tool.background-state.test.ts`: 6 failed — **pre-existing
  baseline environment failure**: the identical 6 failures reproduce with the
  two modified source files reverted to `HEAD` (`22d4b4b44…`) in the same
  runner; failure is `Command failed to spawn` / empty tool result under this
  host (no seatbelt/helper), unrelated to BWA-02 (the default `"yield"` path
  is unchanged by the diff).

## W4 qualification status (honest, partial)

| ID | Status |
| --- | --- |
| Q01–Q06 | partially covered by R01–R06 at the tool/manager seam (SYNTHETIC_REAL). Provider-admission counting / runtime-level scripts (Q01 provider admissions, Q06 subscription-race, Q13 scripted-provider polling contrast) were NOT executed. |
| Q07–Q12, Q14, Q15 | NOT_EXECUTED (no necessity mutant run, no TWL/compaction/restart scripted witness). |
| Q13 | NOT_EXECUTED (tool-level witness only; scripted provider loop not driven). |
| W3 Dafny SJ01–SJ09 / differential / mutation controls | NOT_EXECUTED. No Dafny model authored; canonical VTK gate not run. |
| Canonical VTK gate | NOT_EXECUTED (`nix develop` cache read-only on this host; `dafny 4.11.0`, `bun 1.4.4`, node in `/nix/store` were located but the gate was not integrated with a new kernel). |
| repository hygiene | PASS (`receipts/hygiene.log`: 18588 tracked paths, 0 ephemeral root fixtures). |
| extension typecheck | PASS (`bun x tsc --noEmit` in `apps/vscode`, exit 0; `receipts/extension-typecheck.log`). |

Evidence classes: R01–R06 are SYNTHETIC_REAL controlled-harness witnesses, not
LIVE model evidence. `HISTORICAL_INCIDENT_CAUSALITY=CAPTURE_INSUFFICIENT`,
`LIVE_QUALIFICATION=NOT_EXECUTED`.
