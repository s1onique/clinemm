# ACT-CLINEMM-HAA-04-03-C8 — REAL CONSUMER AND SEAM INVENTORY

Production delta: NONE. Every symbol below is UNCHANGED shipped source at
HEAD `779f17a9e2728dfbdff073631385b10175c1dcae`.

## A. The actual shipped producer → consumer chain

| # | Seam | Symbol / file | Event time | What it carries |
|---|---|---|---|---|
| 1 | Preparation observation | `observePreparationAttribution` — `sdk/packages/core/src/observability/context-economics-preparation-capture.ts:361` | preparation time | E2 endpoints (`originalBytes`/`projectedBytes`), `compositeEdge`; scope facts from `scopeFactsFor` (line 344) = **taskId + modelId + requestedProviderId only** |
| 2 | Retained E2 row | `PreparationAttributionRecord` (line 70) + ring `appendToRing` (line 637) | retained | `stageExact`/`stageNet`/`stageEdges`; `predecessor`/`identity`/`scope`/`surface` initialised `unknown`; `submitted: false`; `classification: "unknown"` |
| 3 | Certified submission | `observeDispatchFromProviderSubmission` — `apps/vscode/src/sdk/task-work-ledger/dispatch-attribution-runtime.ts:350` | submission time | certified physical attempt (TDP pop P); calls `notifySubmittedLineage` (line 302) |
| 4 | Submitted lineage authority | `observeSubmittedRequestLineage` — capture.ts:476 (C7) + `bindSubmittedLineage` (line 561) | submission time | exact task/session/preparation + certified attempt; `predecessor`/`identity`/`scope` from `classify*`; `finalRepresentationRelation`; advances `scopeScratch` ONLY here |
| 5 | Final-representation evidence | `FinalClientRepresentation` (capture.ts:200) ← `payload.finalProjectionFingerprint/Representation/RepresentationVersion/FingerprintProducer`; producer `computeFinalProjectionFingerprint` — `sdk/packages/shared/src/runtime/compaction-token-evidence.ts:257`, emitted by `sdk/packages/agents/src/agent-runtime.ts:10653` | final client projection (after hooks/budget/compaction) | whole client representation digest; **client-side only**, never provider wire/cache identity |
| 6 | Pure decision kernel | `classifyRequestSeries` — `context-economics-attribution.ts:208`; adapters `classifyGatedRequestSeries`/`classifyScopeComparability`/`classifyLogicalIdentityRelation`/`classifySurfaceRelation` — `context-economics-bridge.ts:175/361/402/253`; roster `REQUIRED_SCOPE_DIMENSIONS` (9 dims) line 334 | pure | E3 class; `classifySurfaceRelation` is a DIFFERENT (message-prefix) comparator and is NEVER used to classify submitted lineage (capture.ts:97) |
| 7 | Archive builder / classification consumer | `buildCacheEvidence` — `apps/vscode/src/sdk/cache-economics-export.ts`; `classificationCounts[record.classification]++` (line 630); `projectionAttribution` disclosure (lines 686–699) | export time | `classifications` count map, `stagesExact/stagesUnknown`, `dispatchBinding` counts |
| 8 | Archive source join | `joinCacheEvidence` + `joinPreparationDispatchBindings` — `apps/vscode/src/sdk/automatic-incident-export-sources.ts:1001/924`; consumed by `prepareAutomaticIncidentExport` / `writeAutomaticIncidentZip` — `automatic-incident-export.ts:65` | export time | identity-bound `dispatch.status` (joined/unjoined/ambiguous/unknown), attempted/physical attempts with per-attempt `usageStatus`/tokens |

## B. Real (non-test) consumers of the classification and its inputs

| Consumer | Input | Action / output | Already-available evidence | First material missing fact |
|---|---|---|---|---|
| `buildCacheEvidence` `classificationCounts` (cache-economics-export.ts:628–631) | `record.classification` over retained rows | report-only count map in `cache-evidence-summary.json.projectionAttribution.classifications` | classification counts, `stagesExact`/`stagesUnknown`, `coverage`, `retention` | none material for bounded economics — report-only |
| `dispatchBinding` disclosure (cache-economics-export.ts:649–675) | `dispatchBindings` (C7-C2 exact join) + per-attempt usage | per-attempt `usageStatus` + tokens, `certifiedAttempts`, `attemptsWithKnownUsage/Unknown` | known-zero / unknown / known usage; counts | none material — usage is provider-reported |
| Automatic incident export ZIP (`automatic-incident-export.ts` member writer, line 744–749) | `projectionAttributionRecords` (record + dispatch binding) | JSONL member + summary member read back | full retained row + binding | none material |
| E2 projection measurement (`deriveProjectionStageConservation`, `buildProjectionStageObservations`) | `originalBytes`/`projectedBytes` | `stageExact`, `stageNet`, `stageEdges` | signed telescoping conservation | none material |

**No real consumer alters behaviour from the E3 class.** There is no UI, policy,
compaction, routing, retry or persistence decision that reads
`record.classification`, `finalRepresentationRelation` or `surface` outside
report-only archiving. Grep evidence (`classification`/`finalRepresentationRelation`/
`classifications` excluding tests/dist) returns only the export builder, the
capture module, and the C7/C7-C1/C7-C2 witnesses.

## C. Decision-consumer material table (necessity question)

The bounded economics question these consumers actually answer is: *"did the
effective context projection shrink, and what did the provider report for the
physical attempts, attributed to the exact task/preparation/attempt?"* That
question is answered today by:
- E2 quantitative measurement (`stageExact`/`stageNet`),
- attributed E1/E4/E5 per-attempt provider-reported usage (`usageStatus` + tokens),
- `finalRepresentationRelation` (`equal`/`differs`/`unknown`) and
- the truthful conservative `unknown` for E3 positive classification.

No consumer poses a question that requires a positive append/replacement or a
same-task supersession class.
