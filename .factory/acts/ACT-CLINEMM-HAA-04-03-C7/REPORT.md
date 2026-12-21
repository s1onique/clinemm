# ACT-CLINEMM-HAA-04-03-C7 — FINAL SUBMISSION LINEAGE AUTHORITY — REPORT

ACT_ID=ACT-CLINEMM-HAA-04-03-C7-FINAL-SUBMISSION-LINEAGE-AUTHORITY-01
TERMINAL_DISPOSITION=D2 (HAA04_03_C7_FINAL_SUBMISSION_AUTHORITY_PARTIAL)
HAA04_03_OVERALL=D2

## Why D2 (and not D1)

The bounded C7 increment is implemented, RED/GREEN/ablation-qualified,
Dafny-proved, mutant-tested and oracle-corresponded. Two mandatory D1 families
were NOT executed in this run and are therefore reported honestly as missing:

1. Predecessor formal re-execution (HAA-04-02-C2 176/0, HAA-04-03 kernel 49/0,
   C5 model 100/0 + 13 mutants + 29-row oracle, C6-C1 model 100/0 + 7 mutants,
   430-row oracle) — NOT re-run in this session.
2. Canonical native source-admission / OPD successor manifest requalification
   for the changed `sdk/packages/agents/src/agent-runtime.ts` — NOT executed in
   this session (the manifest under `factory/` was not located/qualified here).

Everything else required by W1/W2/W3 was executed and observed.

## ENTRY_HEAD / TREE

ENTRY_HEAD=451846b99174933495b790c299a6a8661806b0c5
ENTRY_TREE=31f4c221166ce103a5ac8ddfa7a529006d3db865
(branch main; tracked state clean at entry; protected stashes preserved)

## PREDECESSOR CUSTODY

HAA-04-03-C6-C1 custody read from `.factory/acts/ACT-CLINEMM-HAA-04-03-C6-C1/`
(REPORT.md) and preserved untouched: the C6-C1 model bytes
(`haa0403c6c1.scope-comparability.dfy`) and the C6-C1 classifier
(`classifyScopeComparability` / `classifyGatedRequestSeries` in
`context-economics-bridge.ts`) were NOT modified. The C3/C4/C5/C6 witnesses
were re-executed after the repairs: 6 + 2 + 7 + 2 passed (one documented C6
expectation contrast, see ablation.md).

## SELECTED SEAM

- Submission channel: `AgentRuntime.openTaskLifecycleStream` →
  `observeProviderRequestSubmitted` → `modelBehaviorTraceSink` →
  `TDP03_DISPATCH_ATTRIBUTION_SINK.onProviderRequestSubmitted` →
  `observeDispatchFromProviderSubmission` (certification) →
  `observeSubmittedRequestLineage` (bounded submitted lineage).
- Final client representation producer: incumbent
  `computeFinalProjectionFingerprint` (`buildProviderDispatchRecord`) — the
  payload fields `finalProjectionFingerprint` / `finalProjectionRepresentation`
  / `finalProjectionRepresentationVersion` / `finalProjectionFingerprintProducer`
  are carried on the real submission observation.
- Preparation seam: `SessionRuntimeOrchestrator.prepareProviderMessagesForApi`
  → `observePreparationAttribution` (E2 only).

## RED / GREEN / ABLATION

See `ablation.md`. Both repairs: RED reproduced, bounded correction, exact
ablation back to RED, restore to GREEN. No assertion relaxation; the single
test-expectation change is the documented C6 message-prefix → C7 FINAL
representation contrast.

## FORMAL COVERAGE, MUTANTS, ORACLE

See `formal-coverage.md`. Dafny 4.11.0 verified the include set 138/0 (log:
`haar0403c7-dafny-verify.log`); 12/12 semantic mutants rejected
(`haa0403c7-mutants.log`, `haa0403c7-mutants-receipt.json`); translated-JS
harness produced 94 canonical rows; correspondence suite 95/95 passed, 0
skipped (`haa0403c7-correspondence-receipt.txt`,
`haa0403c7-model-oracle-rows.txt`, `raw-c7-correspondence-vitest.json`).

## OBSERVER PRIVACY / RETENTION

Retained rows add only bounded derived facts (`submitted`,
`finalRepresentationRelation`); no raw text, system prompt, schema, options,
credentials or digest is exported (asserted against the actual ZIP members in
ROW1). Bounded ring (256), pending index (256), scope scratch (32), attempt set
(8); retention accounting unchanged.

## UNCOVERED FACTS (explicitly out of scope)

- Full positive E3 scope comparability from the production seam (only
  taskId/modelId/requestedProviderId are supplied → comparability `unknown`).
- Message-prefix append/replaced classification for submitted lineage.
- Provider-wire byte identity, provider cache hits.
- Full supersession/eviction stress beyond the bounded capacities.

## GATES

- extension `tsc --noEmit` (apps/vscode): PASS (exit 0).
- repository hygiene gate: PASS (24215 tracked paths).
- affected `biome lint`: 0 errors (infos only).
- SDK dist rebuild (core + agents): PASS; the changed core/agents source is
  what the extension witness route imports.
- oracle correspondence runner: PASS.

## EVENT FILES

`ablation.md`, `formal-coverage.md`, `spy-vs-observation.md`,
`haar0403c7-dafny-verify.log`, `haa0403c7-mutants.log`,
`haa0403c7-mutants-receipt.json`, 12 × `haa0403c7-mutant-*.txt`,
`haa0403c7-correspondence-receipt.txt`, `haa0403c7-model-oracle-rows.txt`,
`raw-c7-correspondence-vitest.json`, `raw-c7-correspondence-vitest.log`,
`raw-c7-harness-translate-run.log`, `haa0403c7-witness-tests.log`,
`haa0403c7-agents-tests.log`, `SHA256SUMS`.

TOKEN_OR_COST_SAVINGS=NOT_ESTABLISHED
LIVE_QUALIFICATION=NOT_EXECUTED
VSIX_INSTALL=NOT_AUTHORIZED
PUSH=NOT_PERFORMED
