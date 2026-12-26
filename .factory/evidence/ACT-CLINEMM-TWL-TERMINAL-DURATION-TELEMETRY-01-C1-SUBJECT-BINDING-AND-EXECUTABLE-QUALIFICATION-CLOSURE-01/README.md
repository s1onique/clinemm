# ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01-C1 — evidence index

Disposition: **D2 — TWL_TERMINAL_DURATION_TELEMETRY_C1_BOUNDED_PARTIAL_QUALIFICATION_GAP**
(bounded correctness repair delivered and evidenced; residual qualification
conditions remain unestablished — see "Outstanding residuals").

## W0 — custody

- Repository root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm`
- Origin: `git@github.com:s1onique/clinemm.git`; branch `main`
- ENTRY_HEAD: `893b092ca88993b62fe4c2808dd92b2f3da7b838`
- ENTRY tree: `f3e3aa987e3d60984f2aef9bcae8fe3e99ea1f08`
- Entry working tree clean (`git status --short` empty).
- 2 protected stashes untouched, 14 prunable `/private/tmp` worktrees untouched.
- Predecessor ancestry: `git merge-base --is-ancestor 391ecc40b5e16f35a77033baaf7fc6abfca60da8 HEAD` → exit 0.
- Predecessor evidence left immutable:
  `.factory/evidence/ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01/` (unchanged).

### F01 — predecessor attestation discrepancy (recorded, NOT rewritten)

The predecessor root was attested while its README declares D02 PARTIAL, D03–D05
and D10–D13 NOT_EXECUTED, and only M2 executed. That historical attestation is NOT
a D1 qualification receipt and is not evidence for this C1. It was not
un-attested, rewritten or reopened.

## W1 — reproduced defects and the bounded repair

### R1 — capture subject binding (reproduced on actual production code)

Probe: `probes/r1-capture-subject-binding-repro.ts` (SYNTHETIC_OBSERVATION +
REAL_PRODUCTION_CODE — **not LIVE**).

Command: `/opt/homebrew/bin/bun run .factory/evidence/ACT-…-C1-…/probes/r1-capture-subject-binding-repro.ts`

RED (pre-repair), exit 1:

```json
{"scope":"task","taskId":"A","taskStartedAt":"1970-01-01T00:00:01.000Z","reportCapturedAt":"1970-01-01T00:00:02.000Z","durationAvailability":"unavailable","duration":null}
```

A foreign subject B's task-start anchor was attributed to A.

GREEN (post-repair), exit 0, `R1_NOT_REPRODUCED`:

```json
{"scope":"task","taskId":"A","taskStartedAt":null,"reportCapturedAt":"1970-01-01T00:00:02.000Z","durationAvailability":"unavailable","duration":null}
```

A keeps its own `taskId` and its independently sampled `reportCapturedAt`; both
observation-derived components are unavailable.

### R2 — report-resolver subject conservation (reproduced)

Permanent regression:
`apps/vscode/src/sdk/__tests__/terminal-telemetry-resolver-subject-conservation.c1.test.ts`.

RED (pre-repair): `AssertionError: expected 'FOREIGN-SUBJECT-B' to be
'SESSION-C1-R2-RESOLVER-A'` — the resolver accepted a caller-supplied
`ClineTerminalTaskTiming` for any subject (`session-host.ts`: `taskTiming ??
buildUnavailableTaskTiming(subject)`). The positive same-subject control PASSED
throughout.

GREEN (post-repair): 3 tests pass (foreign rejected, same-subject retained,
absent → explicit unavailability).

### Repair (minimal, ACT-owned)

| Path | Change |
| --- | --- |
| `sdk/task-work-ledger/terminal-task-timing.ts` | `canonicalSubjectIdentity`, `observationIsBoundToSubject`; `captureTerminalTaskTiming` admits the observation's anchor/duration ONLY when the observation declares the requested canonical subject. New `bindTaskTimingToSubject` (receiving-seam subject conservation) and `captureTerminalTaskTimingForTracker` (the ONE shared production composition). |
| `sdk/task-work-ledger/session-host.ts` | resolver uses `bindTaskTimingToSubject(subject, taskTiming)` instead of trusting the caller's timing. |
| `sdk/SdkController.ts` | `captureTerminalTaskTimingForSubject` calls the shared `captureTerminalTaskTimingForTracker`. |
| `sdk/task-work-ledger/terminal-task-timing.test.ts` | +R1/R2 unit regressions (23 tests). |
| `sdk/__tests__/terminal-telemetry-task-duration.integration.test.ts` | F03: `makeCapture` replaced with the real production composition (no test-side timing reconstruction). |
| `sdk/__tests__/terminal-telemetry-resolver-subject-conservation.c1.test.ts` | new R2 permanent regression. |

No change to the Elm kernel, Ledger schema/state/transitions, OBS05
classification/persistence/phase semantics, settlement/authority, header
publisher, or provider/model text.

## W2 — executable correspondence established

```
SdkController.taskTelemetry (real TaskTelemetryTracker, started for the real subject)
  -> SdkController.captureTerminalTaskTimingForSubject
     -> captureTerminalTaskTimingForTracker        (shared, also used by the witness)
        -> tracker.captureTaskTimingForSubject      (read-only, subject-checked; never get())
        -> captureTerminalTaskTiming                (wall clock read ONCE)
           -> projectTerminalTaskTiming             (pure validation/shape)
  -> resolveTerminalTelemetryReportForSession       (real resolver, subject-conserving)
     -> bindTaskTimingToSubject / buildTerminalTelemetryReport
  -> accepted terminal row publication
```

D01 witness (integration, SYNTHETIC_REAL): `terminal-telemetry-task-duration.integration.test.ts`
now builds timing via `captureTerminalTaskTimingForTracker(tracker, subject, () => REPORT_CAPTURED_MS)`
— exact OBS05 decomposition `{16000, 11000, 5000, 0, complete}`, UTC anchors, single
footer, model bytes unchanged. GREEN (1 passed).

## W3 — sensitivity mutants

NOT EXECUTED in this pass: M1a, M1b, M2, M3, M4. The predecessor's M2 receipt was
not re-verified. Declared residual.

## W4 — gates run

| Gate | Command | Result |
| --- | --- | --- |
| affected vitest suites | `cd apps/vscode && bun run test:vitest src/sdk/__tests__/terminal-telemetry src/sdk/task-work-ledger/terminal-task-timing.test.ts src/sdk/task-work-ledger/terminal-telemetry-projection.test.ts src/sdk/task-work-ledger/terminal-telemetry-report.test.ts` | 7 files, **79 passed** |
| extension typecheck | `cd apps/vscode && bun x tsc --noEmit -p tsconfig.json` | exit 0 |
| R1 probe | see above | RED → GREEN |
| R2 regression | `cd apps/vscode && bun run test:vitest src/sdk/__tests__/terminal-telemetry-resolver-subject-conservation.c1.test.ts` | 3 passed |
| scoped Biome | `bun x biome check` on changed files | 1 error remaining (not isolated); `terminal-task-timing.ts` + the new R2 test are clean |

## Outstanding residuals (why D2, not D1)

1. **W3 mutants M1a, M1b, M2, M3, M4** — not executed.
2. **D02–D05, D10–D13** — no new witnesses.
3. **Webview terminal-footer consumer / copy / export / restore tests** — not run.
4. **Scoped Biome** — 1 error remains in the changed set.
5. **Mandatory CQ / formal applicability graph** — not documented.
6. **Commit** — the repair, tests and this evidence are in the working tree;
   the exact committed source identity must be reported from `git rev-parse HEAD`
   after the commit.

Reopen prerequisites: execute M1a/M1b/M2/M3/M4 on the repaired source; add the
D02–D05/D10–D13 real-seam witnesses; run the webview consumer suite; isolate and
clear the Biome error; document the mandatory CQ applicability graph; commit and
bind QUALIFYING_HEAD.
