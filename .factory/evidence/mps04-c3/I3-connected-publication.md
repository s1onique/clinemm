# MPS-04-C3 I3c — connected terminal publication of the skill-exposure section

`I3-CONNECTED-TERMINAL-PUBLICATION|WITNESS-EXECUTED`

## What is REAL in this witness

`apps/vscode/src/sdk/__tests__/mps04c3-i3c-connected-publication.test.ts` drives the
PRODUCTION completion-authorization publication seam of the real
`SdkSessionEventCoordinator` (`promoteCompletionAuthorityMarker`, apps/vscode/src/sdk/sdk-session-event-coordinator.ts#L2691),
with a tracked completion row supplied the way an incumbent task supplies it
(`pendingCompletionAuthorityRow`). Only the presentation sink is a test double, so
the published row can be inspected.

The registry scope is created through the REAL extension seam
(`skillExposureObserverForSession` + `recordSkillExposureSubmission`) with a real
observed load lineage and an exact material digest — not a hand-built accumulator.

## Observed receipt

Command: `~/.bun/bin/bunx vitest run --root apps/vscode src/sdk/__tests__/mps04c3-i3c-connected-publication.test.ts`
Result: **3 passed (3)** — `command-job:cmd_my6y6m0a3q12c5x7`.

1. `publishes exactly ONE honest unavailable section on the promoted row with the model text byte-unchanged`
   — one emitted row; `ts` identical to the completion row; `isAuthoritativelyCompletedResult === true`;
   `text` byte-identical to the model-authored report; `skillExposureReport.coverage === "unavailable"`;
   `totals === null` (NO fabricated zero); `scopeId === SESSION_ID`; markdown contains `NOT zero`.
2. `releases the scope at the cut, so a LATE observation cannot alter the published receipt`
   — after the cut, a duplicate attempt and a genuine second attempt are recorded; the published
   report is byte-identical (`JSON.stringify` equality), and a later resolve is `unavailable` with
   `totals === null`: the released scope cannot be silently reconstructed as complete.
3. `an absent active session still publishes the row with an explicit unavailable receipt and no throw`
   — with no active session the row is still published, outcome conserved, section `unavailable`,
   `totals === null`, `scopeId === ""`.

Honest incident: the FIRST run of this test was `3 tests | 1 failed`. The failure was in the TEST
HARNESS, not the product: case 3 passed `undefined` as the session argument, and in JavaScript an
explicit `undefined` triggers the parameter default, so the coordinator still saw the real session
(`expected 'SESSION-MPS04-C3-I3C-CONNECTED' to be ''`). Repaired by using a `null` sentinel; the
re-run is the 3/3 receipt above.

## Source identity

- `9d015a699` — I3c wiring: the coordinator stamp at
  apps/vscode/src/sdk/sdk-session-event-coordinator.ts#L2768-L2788 now runs the HOST-OWNED cut
  `cutSkillExposureReportForSession(scope, { windowComplete: false })` instead of a resolve, and
  releases the scope through the owner lifecycle. `~/.bun/bin/bun -F clinemm check-types` exit 0.
- witness test + this note: the commit carrying this file.

## Honest limit — NOT a populated report

The published section is `unavailable` with NULL totals BY CONSTRUCTION, because the window
completeness fact is a HOST fact and this ACT has no route-coverage authority yet: the alternate
receiving routes (hub receiving composition, trusted user-only slash expansion, model-facing
catalogue vs trusted discovery, slash pass-through non-double-count) are NOT instrumented, so a
`windowComplete: true` would assert a completeness nobody can prove. The coordinator therefore
passes `false` — never a fabricated zero, never an inferred complete window.

Consequences, stated plainly:
- `.factory/evidence/mps04-c3/I3.md` (markers `I3-TERMINAL-STRUCTURED-REPORT|WITNESS-EXECUTED`) is
  **NOT written** and must not be: its checkpoint requires a POPULATED structured report compared
  against the real handoff observation.
- `I2b7-intake-exposure-witness` (exposure-count observability through the extension intake) remains
  blocked on the same host completeness fact, although the I3a cut now makes counts observable
  behind an explicit host-owned `windowComplete: true`.
- Reopen condition: instrument the remaining receiving routes so the host can supply a real
  completeness fact, then flip this ONE fact and re-run this witness with a populated expectation.
