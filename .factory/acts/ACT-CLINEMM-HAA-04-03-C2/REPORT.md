# ACT-CLINEMM-HAA-04-03-C2 — COMPOSED INTEGRATION CLOSURE (PARTIAL)

ACT_ID=ACT-CLINEMM-HAA-04-03-C2-COMPOSED-INTEGRATION-CLOSURE-01
TERMINAL_DISPOSITION=D2 HAA04_03_C2_COMPOSED_INTEGRATION_PARTIAL
HAA04_03_OVERALL=D2
DATE=2026-12-21

## Identity and custody

ENTRY_HEAD/TREE=e594dacec070237797850424e122eebf066e1154 / c0019ba9c0adc3339d5dd59207f23783fe929df4
BRANCH=main
ENTRY_STATE=tracked and staged clean; protected stash `stash@{0}` (SEP01-baseline-vscode) preserved.
SUBJECT_HEAD/TREE=the commit that adds the W1 witness test
  `sdk/packages/core/src/observability/context-economics-preparation-capture.haa0403c2.witness.test.ts`
  on top of ENTRY (recorded in the terminal report; a commit cannot hash itself).
FINAL_HEAD/TREE=the evidence commit that adds `.factory/acts/ACT-CLINEMM-HAA-04-03-C2/` on top of SUBJECT.
C1_CUSTODY=C1 source is present at ENTRY as `e594dace` (title identical to historical C1 subject
  `409a7f8`; diff 409a7f8..e594dace is only the 7 OPD-01-C4-C1 parent files, so C1 content is the
  seven-file diff 4b78b617a..e594dace). C1 historical evidence root was not present in this checkout;
  none was fabricated or replayed. Parent `.factory/acts/ACT-CLINEMM-HAA-04-03/` intact. Prior accepted
  decisions (HAA-04-01/-C1, HAA-04-02/-C1/-C2 176 obligations, HAA-04-03 E4/E2/E3 49 obligations = 225
  cumulative) were NOT reopened and NOT re-executed here.

## Summary of what was actually executed vs. not delivered

This is an honest PARTIAL. W0 admission and the W1 ACTUAL-ACTIVATION GAP were executed with a real
non-network witness. W2 bounded correction, W3 Dafny qualification, W4 full matrix and W5 full
settlement were NOT delivered. No claim of D1 is made.

### W0 — admission and selected route

Selected route: the real selected provider path
  `SessionRuntime.createRuntimeHooks().beforeModel`
    -> `prepareMessagesForModelRequest` -> `prepareProviderMessagesForApi`
    -> `MessageBuilder.buildForApi` (tool-result truncation/repairs)
    -> `AgentRuntime` admission -> non-network `ScriptedModel` dispatch boundary.
Incumbent authorities inspected (not modified): `AgentRuntime` preparation/dispatch identities
  (`preparationRequestId` logical, per-attempt `modelRequestId`), `modelBehaviorTraceSink`
  `onProviderRequestSubmitted`/`onProviderRequestCompleted`, the TDP production adapter
  `apps/vscode/src/sdk/task-work-ledger/dispatch-attribution-runtime.ts` (composed into the session
  host at `vscode-session-host.ts:1176/1180`), `cache-usage-evidence-source.ts`, and the incident
  export chain `automatic-incident-export.ts` / `automatic-incident-export-sources.ts::joinCacheEvidence`
  / `cache-economics-export.ts::buildCacheEvidence`.

### W1 — ACTUAL-ACTIVATION GAP (reproduced; executed evidence)

Evidence: `haa0403c2-w1-activation-gap.txt`.
New witness `context-economics-preparation-capture.haa0403c2.witness.test.ts` drives the real selected
path on the UNMODIFIED C1 entry with an admitted oversized eligible tool result (cap 8000, split
[7000,7000]). Result: 3/3 PASS (`haa0403c2-attribution-kernel-and-witness.txt`: 17 existing kernel
tests + 3 witness = 20/20 PASS).

- W1-GAP-1: production initial state is UNARMED (`captureArmed === undefined`); ring empty;
  `readRetainedPreparationAttribution()` === undefined.
- W1-GAP-2: the real selected path DID dispatch once (provider spy `requests === 1`) yet emitted ZERO
  attribution records (`isPreparationAttributionCaptureArmed() === false`).
- MECHANICS-ONLY (NOT production activation): the direct setter alone enables recording
  (`stageNet === 6000`), proving the gate is functional.

Source-level corroboration (`haa0403c2-source-activation-scan.txt`):
- `setPreparationAttributionCaptureArmed` has NO production caller anywhere in `apps/` or `sdk/`
  (definition + `core/src/index.ts` export + the witness test only).
- The incumbent `setRetainedCacheUsageCaptureArmed` likewise has NO production caller (definition +
  `__tests__` only); the incumbent usage ring records unconditionally at
  `message-translator.ts:2845::recordRetainedCacheUsage`.
- `observePreparationAttribution` is called only by the orchestrator observer, which is gated on the
  unarmed gate.
Consequence: the C1 attribution integration is INERT in the real runtime. `readRetainedPreparationAttribution`
returns `undefined`, so `joinCacheEvidence` attaches no `projectionAttribution` and the export summary
reports attribution `availability: UNAVAILABLE`. No preparation is ever observed, classified, or
exported.

### Additional structural gaps identified (NOT repaired; no leading-hypothesis edit)

- FINAL-SURFACE lineage: the observation context is passed only on the `prepareTurn` /
  `prepareMessagesForApi` closure path (orchestrator L2420); the `beforeModel` /
  `prepareMessagesForModelRequest` final-preparation path (L2313 -> L2530) passes NO
  `observationContext`. So even if armed, the FINAL dispatched surface after `beforeModel` transforms is
  not observed, and there is no correlation to the physical attempt (`modelRequestId`) or to usage
  receipts (`onProviderRequestCompleted`). C1 observes at orchestrator preparation only.
- ACTIVATION AUTHORITY: there is NO incumbent production arming/config authority for retained evidence
  capture to wire to (both `setPreparationAttributionCaptureArmed` and `setRetainedCacheUsageCaptureArmed`
  have zero production callers). Wiring activation requires an operator-owned safe-evidence arming
  decision (or explicit extension of the incumbent content-free recording policy), which was not
  fabricated here.
- REFUSAL / SUPERSESSION, RETENTION bound (total digest-chain state), and cross-task lifecycle scope
  were inspected at source level only and NOT corrected.

### W2 — bounded correction

NOT DELIVERED. The activation GAP was reproduced (W1) but not repaired: no production arming authority
exists to wire to without an operator-owned evidence-config decision, and the required corrected contract
(C1-I1..I4) needs final-surface lineage, dispatch/usage correlation, refusal/supersession and retention
work that was not implemented.

### W3 — Dafny composed qualification (C1-I1..I4)

NOT DELIVERED. Dafny 4.11.0 is installed and the accepted HAA-04-03 model exists
(`tools/formal-verification/verification/haa0403.context-economics-attribution.dfy` + harness), but the
225 predecessor obligations were not re-run and no new C1-I1..I4 bridge model, negative discriminators,
or executable-oracle correspondence to actual runtime capture/export was produced.

### W4 — real-route matrix and gates

NOT DELIVERED beyond the targeted witness/kernel suites (20/20 PASS). No production ablation, no
capture-on/off/fault comparison, no full real-route matrix, no extension-typecheck / hygiene execution
recorded by this ACT.

### W5 — frozen-subject evidence and settlement

PARTIAL. This evidence root records the executed W0 admission, W1 GAP receipts, source scan, and the
targeted test receipt. The W1 witness is committed as the bounded delivered source/test work. The
host-verification children (`repository-hygiene`, `extension-typecheck`) and the root semantic
attestation are settled honestly as a PARTIAL account.

## Mandatory terminal report

ACT_ID=ACT-CLINEMM-HAA-04-03-C2-COMPOSED-INTEGRATION-CLOSURE-01
TERMINAL_DISPOSITION=D2 HAA04_03_C2_COMPOSED_INTEGRATION_PARTIAL
HAA04_03_OVERALL=D2
ENTRY_HEAD/TREE=e594dacec070237797850424e122eebf066e1154 / c0019ba9c0adc3339d5dd59207f23783fe929df4
C1_CUSTODY_HISTORICAL_GAPS_AND_PARENT_225_CONSERVATION=C1 source present at ENTRY as e594dace (equivalent to historical C1 subject 409a7f8; 409a7f8..e594dace diff is only the 7 OPD-01-C4-C1 parent files). C1 historical evidence root absent here; none fabricated. Parent .factory/acts/ACT-CLINEMM-HAA-04-03/ intact. 225 predecessor obligations (176 HAA-04-02-C2 + 49 HAA-04-03) NOT reopened and NOT re-verified by this ACT.
SELECTED_ACTUAL_ROUTE_INCUMBENT_DISPATCH_AND_EXPORT_AUTHORITY=SessionRuntime.beforeModel -> prepareMessagesForModelRequest -> prepareProviderMessagesForApi -> MessageBuilder.buildForApi -> AgentRuntime admission -> non-network ScriptedModel spy. Incumbent TDP adapter dispatch-attribution-runtime.ts (composed at vscode-session-host.ts:1176/1180), cache-usage-evidence-source.ts, automatic-incident-export.ts / joinCacheEvidence / buildCacheEvidence inspected, not modified.
ACTUAL_ACTIVATION_GAP_RED_GREEN_AND_PRODUCTION_CONFIG=ACTUAL-ACTIVATION GAP reproduced (executed). No GREEN repair; no production arming config exists to wire. Reopen: operator-owned safe-evidence arming authority (or explicit extension of the incumbent content-free recording policy) + final-surface observation context on the beforeModel path.
PREPARATION_STAGE_METRICS_ACTUAL_E2_AND_METER_SCOPE=C1 measureToolResultTextBytes counts type==='tool_result' TEXT slots in the MessageWithMetadata (pre-provider-format) representation (matches MessageBuilder internal 'tool_result' blocks); NOT the final formatted/wire surface. No E2 emitted in the real runtime (unarmed).
FINAL_SURFACE_LINEAGE_RETRY_APPEND_REPLACEMENT_E3=NOT QUALIFIED. beforeModel path passes no observation context; no attempt/usage correlation; E3 never emitted in production.
ACTUAL_DISPATCH_PHYSICAL_ATTEMPT_USAGE_RECEIPT_CORRELATION=NOT DELIVERED.
REFUSAL_SUPERSESSION_FAILED_ATTEMPT_AND_UNKNOWN_OUTCOMES=NOT DELIVERED.
BOUNDED_BRIDGE_DELTA_NECESSITY_ABLATION=NONE. No production source change; only a W1 witness test added.
RETENTION_PRIVACY_EXPORT_READBACK_AND_NONINTERFERENCE=C1 retains content-free counts/ids/enums only; not modified. No record can be emitted in the real runtime (never armed).
FORMAL_COVERAGE_E1_E5_C1_I1_I4=NOT DELIVERED for C1-I1..I4. Parent E1-E5 model untouched, not re-run.
DAFNY_VERIFY_AUDIT_AND_NEGATIVE_DISCRIMINATORS=NOT EXECUTED by this ACT (Dafny 4.11.0 present).
EXECUTABLE_MODEL_TO_ACTUAL_RUNTIME_CAPTURE_EXPORT_CORRESPONDENCE=NOT DELIVERED.
UNCOVERED_OR_UNOBSERVABLE_FORMAL_PROVIDER_SCOPE=Not addressed. No whole-runtime/wire/cache-hit/cost claim.
AFFECTED_TESTS_TYPECHECK_LINT_AND_ARTIFACT_GATES=Targeted 20/20 PASS (17 pre-existing haa0403 kernel + 3 new W1 witness). No dist rebuild; extension-typecheck/hygiene deferred to host children.
HOST_LEDGER_SETTLEMENT=Children repository-hygiene and extension-typecheck (host-verified executable) then root semantic attestation as a PARTIAL (D2) account.
SUBJECT_HEAD/TREE=commit adding the W1 witness test (recorded in terminal report).
FINAL_HEAD/TREE=evidence commit adding .factory/acts/ACT-CLINEMM-HAA-04-03-C2/.
EVIDENCE_ROOT_AND_SHA256_MANIFEST=.factory/acts/ACT-CLINEMM-HAA-04-03-C2/ (REPORT.md, SHA256SUMS, haa0403c2-w1-activation-gap.txt, haa0403c2-source-activation-scan.txt, haa0403c2-attribution-kernel-and-witness.txt).
TOKEN_OR_COST_SAVINGS=NOT_ESTABLISHED
LIVE_QUALIFICATION=NOT_EXECUTED
VSIX_INSTALL=NOT_AUTHORIZED
PUSH=NOT_PERFORMED
NEXT_SINGLE_STEP=Obtain an operator-owned safe-evidence arming/config decision for retained content-free attribution capture (or authorization to extend the incumbent unconditional content-free recording convention), then implement bounded W2 (wire activation + final-surface observation context + preparation->attempt->usage binding via incumbent TDP identities + refusal/supersession), then W3 Dafny C1-I1..I4 + oracle correspondence.
