# ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01 — evidence index

## Custody

- Repository root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm`
- Origin: `git@github.com:s1onique/clinemm.git`, branch `main`
- ENTRY_HEAD: `8b837928bd456c0b3bde4dacc743139d3d56c42a`
- ENTRY tree: `3a29d8ed2c3ec04585c865958c5096d9483798c3`
- Entry working tree clean; two protected stashes and 14 prunable `/private/tmp`
  worktrees left untouched.
- No remote push. No VSIX build/package/install, no extension activation, no GUI
  dogfood, no live deployment.

## Implementation boundary (additive, observational)

Production files changed (see `w1-production-impl.patch` for the exact diff):

| Path | Change |
| --- | --- |
| `apps/vscode/src/sdk/task-work-ledger/terminal-task-timing.ts` | NEW pure module: `projectTerminalTaskTiming`, `captureTerminalTaskTiming`, `formatAccountedDuration`, `renderTaskTimingFooterLines`, `toCanonicalUtcIso`, `buildUnavailableTaskTiming` |
| `apps/vscode/src/shared/ExtensionMessage.ts` | additive optional `taskTiming?: ClineTerminalTaskTiming` on `ClineTerminalTelemetryReport`; new `ClineTerminalTaskTiming` / `ClineTerminalTaskTimingDuration` types |
| `apps/vscode/src/sdk/task-telemetry-tracker.ts` | NEW read-only subject-checked `captureTaskTimingForSubject(subjectTaskId)` (does NOT call `get()`, so it mints no header publication identity) |
| `apps/vscode/src/sdk/task-work-ledger/terminal-telemetry-report.ts` | timing lines threaded through `renderTerminalTelemetryFooter`, `renderUnavailableTerminalTelemetryFooter`, `buildTerminalTelemetryReport` |
| `apps/vscode/src/sdk/task-work-ledger/session-host.ts` | `resolveTerminalTelemetryReportForSession` gains optional 4th `taskTiming` arg (defaults to `buildUnavailableTaskTiming(subject)`, reads no clock) |
| `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` | completion (C10) + canonical failed paths call `captureTerminalTaskTiming` and pass it into the resolver |
| `apps/vscode/src/sdk/sdk-task-control-coordinator.ts` | cancellation/abort path calls `captureTerminalTaskTiming` and passes it into the resolver |
| `apps/vscode/src/sdk/SdkController.ts` | `captureTerminalTaskTimingForSubject` helper wired into both coordinators (`captureTerminalTaskTiming` option) |

No change to the Elm ledger kernel, its schema/state/transitions, OBS05
classification/persistence/phase semantics, scheduling, allocation, settlement
authority, or provider-bound message contents.

## Real capture / publish seams

- completion / failure: `SdkSessionEventCoordinator.promoteCompletionAuthorityMarker`
  and `stampTerminalTelemetryOnAbnormalRows`
- cancellation / abort: `SdkTaskControlCoordinator.resolveCancelledTerminalTelemetryReport`
- identity: the subject is the session/task id the report is resolved for; the
  tracker accessor returns `undefined` on ANY mismatch (stale / other task), so
  the timing degrades to explicit unavailability rather than borrowing another
  subject.
- ordering: capture happens at the accepted publication seam (the same seam that
  already builds the Ledger report), so the duration is the OBS05 accounting
  as-of-publication. Phase-write ordering was NOT changed.

## W1 — genuine feature-absence RED → GREEN

Command (same for RED and GREEN):

```
/opt/homebrew/bin/bun run --cwd=<repo>/apps/vscode test:vitest \
  src/sdk/__tests__/terminal-telemetry-task-duration.integration.test.ts
```

RED (tracked production files reverted to ENTRY_HEAD, witness left in place):

- `AssertionError: expected undefined to be defined` at
  `expect(timing).toBeDefined()` (test line 246) — the unmodified seam attaches
  no `taskTiming` to an otherwise valid, accepted completion report.
- Exit code 1. This is a behavioural feature-absence RED (not a typecheck /
  import failure): the Ledger report published successfully, only the timing
  was absent.

GREEN (implementation restored via `git apply` of the saved patch):

- 1 passed (1). The same witness now observes `scope: "task"`, `taskId`,
  `taskStartedAt` / `reportCapturedAt` UTC ISO anchors, and the exact OBS05
  decomposition `{ elapsedMs: 16000, activeMs: 11000, waitingMs: 5000,
  unknownMs: 0, coverage: "complete" }`, plus the deterministic Markdown lines.

## W2 — witness matrix (honest status)

Test files added:
- `apps/vscode/src/sdk/__tests__/terminal-telemetry-task-duration.integration.test.ts`
- `apps/vscode/src/sdk/task-work-ledger/terminal-task-timing.test.ts`

| ID | Status | Evidence |
| --- | --- | --- |
| D01 | PASS (SYNTHETIC_REAL) | integration witness + unit projector/format tests: exact decomposition, coverage, UTC anchors, byte-stable lines |
| D02 | PARTIAL | integration witness proves timing appears on the accepted report and NOT in model text (`published.text` unchanged, no footer heading in text) |
| D03 | NOT_EXECUTED | cancellation seam wired; no dedicated cancellation witness added in this pass |
| D04 | NOT_EXECUTED | failure seam wired; covered structurally only |
| D05 | NOT_EXECUTED | continuation/resume byte-stability not separately witnessed |
| D06 | PASS (unit) | `reports explicit unavailability for a STALE/MISMATCHED subject` — mismatched subject yields `duration: null`, `taskStartedAt: null`, `taskId` preserved |
| D07 | PASS (unit) | partial preserved verbatim; measured zero distinct from missing |
| D08 | PASS (unit) | malformed/negative/NaN/Infinity/unsafe-integer/inconsistent-sum/mis-attributed all rejected; throwing clock degrades only the anchor; throwing reader degrades only the duration |
| D09 | PASS (unit) | wall-clock step backward preserves truthful nonmonotone anchors and leaves OBS05 duration unchanged |
| D10 | NOT_EXECUTED | disabled-TWL footer-free path not separately witnessed (existing suites still pass) |
| D11 | NOT_EXECUTED | persistence/restore/copy-export byte-stability not separately witnessed |
| D12 | NOT_EXECUTED | duplicate-publication witness not separately added (existing single-report tests still pass) |
| D13 | NOT_EXECUTED | phase-observer/capture ordering not separately witnessed |
| D14 | PASS | 227 tests across 12 suites green (existing OBS05 restore/continuation/epoch + terminal-telemetry allocation/settlement suites unchanged) |

## W3 — semantic sensitivity (M2 executed)

M2 mutant (temporary, uncommitted, ACT-owned):
`terminal-task-timing.ts` — bypass the conservation check
`if (false && activeMs + waitingMs + unknownMs !== elapsedMs) return null`.

Failing assertion (exact):

```
FAIL terminal-task-timing.test.ts > projectTerminalTaskTiming — OBS05 invariants (T2)
  > rejects every malformed / inconsistent observation instead of clamping (D08)
AssertionError: expected { elapsedMs: 16000, …(4) } to be null
  at expect(timing.duration).toBeNull()  (line 152)
```

Restored, then re-ran: 16/16 passed (GREEN). M1, M3, M4 were NOT_EXECUTED.

## W4 — gates

| Gate | Result |
| --- | --- |
| affected vitest suites | 227 passed (12 files) |
| extension typecheck (`bun x tsc --noEmit -p apps/vscode/tsconfig.json`) | exit 0 |
| webview consumer tests | NOT_EXECUTED in this pass (zero UI delta) |
| scoped Biome/format | NOT_EXECUTED in this pass |

## Illustrative footer (SYNTHETIC_REAL)

From the deterministic integration witness (controlled chronology enters real
production code — not a live measurement):

```
- task started: 2027-01-15T08:00:00.000Z
- report captured: 2027-01-15T08:00:20.000Z
- accounted task duration: 16s — active 11s / human waiting 5s / unclassified 0s
- duration coverage: complete
```

