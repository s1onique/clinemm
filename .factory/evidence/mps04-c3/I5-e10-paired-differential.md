# MPS-04-C3 I5/E10 — paired observer differential at the real promotion seam

Witness: `apps/vscode/src/sdk/__tests__/mps04c3-i5-e10-paired-differential.test.ts`
(4 tests, all passing: `bun x vitest run
apps/vscode/src/sdk/__tests__/mps04c3-i5-e10-paired-differential.test.ts --root apps/vscode`).

## Seam

The REAL incumbent terminal publication of `SdkSessionEventCoordinator`
(`promoteCompletionAuthorityMarker`) — the same seam a task reaches when its
completion row is promoted. The SAME completion row (`ts = 4242`,
`say: "completion_result"`, model-authored text) is promoted under FIVE
observer states established through PRODUCTION calls only
(`beginSkillExposureWindow`, `attachSkillExposureRouteObserver`,
`skillExposureObserverForSession`, `recordSkillExposureRequest`).

## The paired differential (non-interference)

| Observable | Result across all five states |
| --- | --- |
| publication cardinality | exactly **1** per promotion |
| row identity (`ts`) | **4242**, unchanged |
| model-authored `text` | **byte-identical**, unchanged |
| authoritative completion marker | **true**, unchanged |

The incumbent tuple `[count, ts, text, authoritative]` has ONE distinct value
across the whole pair set — the observer state changes nothing the incumbent
owns.

## What varies — and only into an honest state

| State | coverage | totals |
| --- | --- | --- |
| `off` (no window) | `unavailable` | `null` (never a fabricated zero) |
| `known-empty` (window + all routes, no events) | `complete` | all zero (a KNOWN empty) |
| `populated` (one attempt + load + request) | `complete` | attempts 1, selected 1, loaded 1, distinctExposed 1, requests 1 |
| `partial` (one oversized request identity) | `partial` | non-null, `overflow > 0` |
| `faulted` (malformed observer input) | `complete` | attempts 2, selected 2, loaded 1, distinctExposed 1, requests 1 |

The `faulted` row is the load-bearing observation: a MALFORMED observer input
(`attemptId: null`, `version: null`) neither throws nor invents a load or an
exposure — the material facts (loaded 1, exposed 1, requests 1) are conserved,
while the identity-less attempt is COUNTED as an unattributed attempt. That is
an honest classification: no fabricated dedupe, no false load.

## Scope discipline

The published section carries the `scopeId` of the session it was cut for
(`mps04c3-i5-e10-populated`, `mps04c3-i5-e10-known-empty`) and their totals
differ — no cross-scope leakage. `cutHostSkillExposureReportForSession` never
throws in any of the five states.

## Honest limits (residual for this item)

NOT claimed by this witness:
- live Elm / installed-GUI capture (separate incumbent witnesses);
- provider request/tool bytes and counts (covered by the I2 submission witness);
- ledger revision numbering across the pair (the TWL/ELM authority suites own
  that; this witness compares publication identity/cardinality and outcome);
- a real host RECEIVER (ChatRow / CompletionOutputRow) render-and-copy
  differential — the receiving path is a separate obligation.
