# ACT-CLINEMM-OPD-01 — W1 RED (executable witness and ablation)

## Tested seam

`apps/vscode/src/sdk/__tests__/authoritative-pause-reason-projection.opd01.test.ts`

It drives, without stubbing, the REAL composed production path:

1. the REAL SDK abort-cause retention
   (`observeSdkAbortCauseRecord` / `captureSdkAbortCauseSnapshot`, re-exported from the
   REAL SDK source by the `@cline/core` vitest stub);
2. the REAL host adapter `resolvePauseCauseForWriter` / `getRetainedAppliedStopEvidence`
   (`apps/vscode/src/sdk/turn-abort-origin.ts`);
3. the REAL `TurnStateTracker.setWithWriter` mutation seam
   (`apps/vscode/src/sdk/turn-state-tracker.ts`);
4. the REAL operator projections: `taskHeaderPresentationStateLabel`
   (TaskHeader, `taskHeaderTelemetryHelpers.ts`) and `pauseReasonPresentation`
   (resume panel, `@shared/pause-reason`).

The runtime record stream is INJECTED (incident-shaped stagnation stop: threshold 5,
final streak 5, episode budget 2/2, run budget 3/4), so the RUNTIME side is
SYNTHETIC_REAL — not a LIVE capture and no live UI operation is claimed.

## RED command

```
cd apps/vscode
bun x vitest run --config vitest.config.ts \
  src/sdk/__tests__/authoritative-pause-reason-projection.opd01.test.ts
```

## RED (ablation) — production projection reverted, same test retained

Ablation: `turn-state-tracker.ts` and `taskHeaderTelemetryHelpers.ts` were restored to
ENTRY_HEAD content while the new test was retained. Exit status 1.

```
× R2: an APPLIED stagnation stop projects 'Paused due to stagnation' on BOTH surfaces, with the budgets distinct
  AssertionError: expected undefined to be 'execution_stagnation_exhausted' // Object.is equality
× R1: an accepted operator interruption projects 'Paused manually' with NO fabricated stagnation detail
  AssertionError: expected undefined to be 'operator_interruption' // Object.is equality
× R3: an abort REQUEST that was never applied does NOT label the state as confirmed stagnation
  AssertionError: expected undefined to be 'unavailable' // Object.is equality

Tests  3 failed (3)
```

Full transcript: `evidence/RED-ablation-transcript.txt`.

The load-bearing defect is therefore confirmed at the production seam: the committed
`resumable` state carried NO authoritative pause cause, and the TaskHeader label
mapping had no path to one.

## GREEN (repair restored)

```
✓ src/sdk/__tests__/authoritative-pause-reason-projection.opd01.test.ts (7 tests)
Tests  7 passed (7)
```

## Conservation controls in the witness

- R1 manual pause: `controller-cancel-task` -> "Paused manually", NO stagnation detail
  even when a previous run's stagnation snapshot is retained.
- R3 unapplied abort request: no snapshot exists -> `unavailable`, never
  "confirmed stagnation".
- R3/R6 foreign session: another session's applied stop never attributes its cause.
- R4 legacy resumable state with no `pauseReason`: explicit
  "Paused — reason unavailable", no crash, no guessed category.
- R5 resume then new stop: any later phase transition clears the cause; the new cause
  wins.
- R7 completion / error / approval / streaming / idle: never labelled paused, no
  stale explanation.
- R6 duplicate/late resumable write: cause idempotent; cause carries the SAME `seq` as
  the phase it explains.
