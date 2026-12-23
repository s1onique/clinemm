# ACT-CLINEMM-HAA-04-03-C8 — NINE SCOPE-FACT AVAILABILITY / PROVENANCE MATRIX

`REQUIRED_SCOPE_DIMENSIONS` (context-economics-bridge.ts:334) lists nine
dimensions. `scopeFactsFor(context)` (context-economics-preparation-capture.ts:344)
supplies only THREE. The table records where each fact CAN be safely observed
and why it is or is not supplied at the selected seam.

| # | Dimension | Supplied by `scopeFactsFor`? | Where it exists / could be observed | Event time | Authority | Verdict |
|---|---|---|---|---|---|---|
| 1 | `taskId` | YES (`context.taskId`) | certified TDP logical key (`key.taskId`, C7-C1 verbatim) | submission time | certified TDP scope | INVARIANT (scope key itself) |
| 2 | `modelId` | YES (`context.modelId`) | `payload.modelId` from the request preparation; `PreparationObservationContext.modelId` | preparation/submission time | runtime preparation | OBSERVED |
| 3 | `requestedProviderId` | YES (`context.providerId`) | `SessionRuntime` provider config; `observation.providerId` | preparation/submission time | runtime config | OBSERVED |
| 4 | `servingProviderId` | NO | provider response / routing layer | provider response time | provider adapter | **UNOBSERVABLE_AT_SELECTED_SEAM** — distinct from requested provider; never inferred one from the other |
| 5 | `contextEpoch` | NO | TDP binding `observationEpoch` exists on the dispatch key, but the capture observation contract (`PreparationObservationContext`/`SubmittedRequestLineageObservation`) carries NO epoch field | dispatch binding time | TDP session binding | **UNOBSERVABLE_AT_SELECTED_SEAM** — contract carries no epoch on either side (verified N06) |
| 6 | `providerRoute` | NO | routing / proxy layer | routing time | provider transport | **UNOBSERVABLE_AT_SELECTED_SEAM** |
| 7 | `requestFormat` | NO | provider adapter serialization | provider wire time | adapter | **UNOBSERVABLE_AT_SELECTED_SEAM** — client representation is not the wire format (C7 contract) |
| 8 | `instructionsDigest` | NO | system-prompt composition; the whole final client representation is hashed as one digest by `computeFinalProjectionFingerprint` but no per-component instruction digest is exposed to the capture seam | preparation time | agent runtime | **UNOBSERVABLE_AT_SELECTED_SEAM** as a separate fact |
| 9 | `toolSchemaDigest` | NO | tool inventory serialization; same as #8 — folded into the whole-representation digest | preparation time | agent runtime | **UNOBSERVABLE_AT_SELECTED_SEAM** as a separate fact |

## Consequence (fail-closed)

Because six of nine required dimensions are unobservable at the selected seam,
`classifyScopeComparability` returns **`unknown`** for every submitted pair that
has a predecessor (N02, N04 fresh scope). A known disagreement on an observed
dimension still DOMINATES (`changed` → `scope-changed`, N04). Comparability is
never `compatible` in shipped production, and no positive E3 series class is
manufactured (`classifyGatedRequestSeries` gate reasons).

`UNOBSERVABLE_AT_SELECTED_SEAM` is recorded rather than instrumenting every
layer, per the ACT contract (no provider call, no raw message/digest archival,
no guessed task/epoch mapping).
