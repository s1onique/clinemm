# ACT-CLINEMM-TDP-03 — Dispatch-Bound Inference Attribution and Economics

- ACT_ID: `ACT-CLINEMM-TDP-03-DISPATCH-BOUND-INFERENCE-ATTRIBUTION-AND-ECONOMICS-01`
- TERMINAL_DISPOSITION: **D2 TDP03_ATTRIBUTION_PARTIAL**
- Repository: s1onique/clinemm — branch `main`
- ENTRY_HEAD `9353e2b8e6c7711a036effa0c9d8f2f82c935dcf` / ENTRY_TREE `8b9ab00d25da69d07dd2e3dc7ec444a8c1795b04`
  clean tracked/staged, single worktree, no protected stashes, no active git op.
- PARENT custody: `.factory/evidence/ACT-CLINEMM-TDP-02-C3-FROZEN-SUBJECT-EXECUTABLE-QUALIFICATION-CLOSURE-01/`
  present (REPORT.md, SHA256SUMS, manifest.json, receipts/). Parent archives untouched.

## 1. W0 — discovered production seam (source identities)

| Seam | Source identity | What it establishes |
| --- | --- | --- |
| Runtime round feed | `apps/vscode/src/sdk/canonical-event-subscription.ts` (`turn-started` -> `feedTaskWorkLedgerRuntimeRound(sessionId, iteration, runId)`) | The runtime's own logical round boundary (`iteration` + `runId`), and the round is charged AFTER the turn starts. |
| Dispatch-bound owner observation | `apps/vscode/src/sdk/task-work-ledger/session-host.ts:6262` `feedTaskWorkLedgerRuntimeRound` | Reads `binding.coordinator.model().activeItemId` at the round tick; ownerless rounds counted separately (`noteOwnerlessRuntimeRound`). A CHARGED round identity is therefore NOT proof of dispatch ownership. |
| Model-request preparation seam | `apps/vscode/src/sdk/task-work-ledger/before-model-composition.ts` `composeTaskWorkLedgerBeforeModel` (composed by `cline-session-factory.ts`, `sdk-session-config-builder.ts`) | The last pre-dispatch hook; receives `AgentBeforeModelContext.snapshot.sessionId`. Distinguishes before-model composition from provider execution. |
| Usage receipt retention | `apps/vscode/src/sdk/cache-usage-evidence-source.ts` (`recordRetainedCacheUsage`, identity = `CacheAttemptIdentity`, bounded ring, `recordsObserved/Retained/Evicted`, absent = UNKNOWN) | Incumbent identity-bound receipt retention with explicit truncation disclosure. Reused (not replaced) as the receipt semantics reference. |
| Allocation evidence | `apps/vscode/src/sdk/task-work-ledger/allocation-evidence.ts` (schemaVersion 3, `TwlAllocationEvidenceCommitted.ledgerRevision`) | Committed ledger revision captured at a boundary; `unavailable` is not zero. |

Source blobs at ENTRY_HEAD: `session-host.ts 7c8ec8d7`, `coordinator.ts ebb2a781`.

## 2. Delivered (ACT-owned, new files only)

1. `apps/vscode/src/sdk/task-work-ledger/dispatch-attribution.ts` — bounded, observational
   dispatch-bound attribution contract: frozen `DispatchAttributionRecord`
   (`owned` / `ownerless` / `unattributed` + bounded reason), scope-bounded
   `DispatchAttributionStore` (capacity-bounded, oldest-first eviction counted),
   idempotent duplicate receipt delivery, explicit receipt-revision CONFLICT,
   foreign-scope refusal, and the conserved per-metric partition
   `summarizeAttribution` (known subtotal = per-owner + ownerless + unattributed;
   `eligibleUnique = knownCount + unknownCount`; known zero != absent; attempt-basis
   receipts excluded from the logical subtotal; exact UTF-8 byte helper).
   `PRODUCTION_RUNTIME_DELTA=NONE` — no incumbent file modified.
2. `tools/formal-verification/verification/tdp03.dispatch-attribution.dfy` — bounded
   abstract contract (DispatchBindingPreserved, ScopedReceiptAdmission,
   UniqueDeliveryAccounting, KnownUnknownPartition, LogicalAttemptSeparation,
   ConservationBounded, UnknownCacheBasisCannotAuthorize, CoverageAndOmission,
   plus non-vacuity lemmas).

## 3. Executed evidence

- `receipts/dafny-version.txt`: Dafny `4.11.0`.
- `receipts/dafny-verify.log`: `dafny verify tools/formal-verification/verification/tdp03.dispatch-attribution.dfy`
  -> **25 verified, 6 errors, exit 4**.

FORMAL_QUALIFICATION=PARTIAL
RUNTIME_CORRESPONDENCE=NOT_EXECUTED (no production-seam witness executed in this delivery)
NONVACUITY=PARTIAL (non-vacuity lemmas compiled; two assertion blocks remain unproved)

## 4. Named gaps and exact reopen condition

- Formal: 6 residual Dafny errors — `ConservationBounded` (bucket-sum induction hint)
  and the incremental count assertions in `NonVacuousMetricPartition`. Reopen:
  discharge them and reach `0 errors`, then record the receipt here.
- Executable witnesses Q01–Q09 are NOT executed: no real coordinator/session-host
  discriminator (dispatch under A, select B, release A), no duplicate/conflicting
  delivery fixtures, no export/privacy/byte-budget receipts, no noninterference run,
  no formal correspondence harness.
- Not wired: no incumbent export/inventory composition point was modified to emit this
  subrecord (no schema version bump, no ZIP/JSONL receipt), so SCHEMA_VERSIONS /
  LEGACY / MANUAL_AUTOMATIC_EXPORT remain NOT_EXECUTED.
- Physical attempts, cost provenance, monotonic duration/overlap and graph join:
  NOT_ESTABLISHED in this delivery.

## 5. Terminal report (observed values only)

ACT_ID / TERMINAL_DISPOSITION: ACT-CLINEMM-TDP-03 / **D2 TDP03_ATTRIBUTION_PARTIAL**
ENTRY_HEAD / ENTRY_TREE / WORKTREE / PROTECTED_STASHES: 9353e2b8 / 8b9ab00d / main / none
PARENT_D1_CUSTODY / MANIFEST_VERIFICATION: present, NOT re-verified in this delivery
W0_DISPATCH_AUTHORITY / SDK_ARTIFACT_IDENTITY / RECEIPT_PRODUCERS: located (section 1) / NOT_EXECUTED / incumbent `cache-usage-evidence-source.ts`
W0_DISCRIMINATOR / RED_IF_REPAIR / UNKNOWN_BOUNDARIES: NOT_EXECUTED / NOT_EXECUTED / dispatch-vs-charge boundary documented
LOGICAL_IDENTITY / PHYSICAL_ATTEMPT_COVERAGE / DISPATCH_OWNER_BINDING: `(sessionId, taskId, observationEpoch, runId, iteration)` / UNAVAILABLE / frozen at boundary by `captureDispatchAttribution`
RECEIPT_SEMANTICS / DEDUP / CONFLICT / LIFECYCLE: logical vs attempt basis + cacheBasis carried / idempotent / explicit / partial
USAGE_BASIS / KNOWN_UNKNOWN_PARTITION / CE_PARITY / COST_PROVENANCE: logical, cacheBasis kept separate / implemented / NOT_EXECUTED / UNAVAILABLE
MONOTONIC_DURATION / OVERLAP / WALL_TIME: NOT_EXECUTED
RETENTION / EXACT_UTF8_BUDGET / PRIVACY / GRAPH_JOIN / CAPTURE_CUT: capacity-bounded + eviction counted / helper only / structural by construction / NOT_EXECUTED / frozen once per key
SCHEMA_VERSIONS / LEGACY / MANUAL_AUTOMATIC_EXPORT: NOT_EXECUTED
Q01..Q09: ALL NOT_EXECUTED
EVIDENCE_CLASSES: STRUCTURAL (source identities) + SYNTHETIC (Dafny)
NONINTERFERENCE: NOT_EXECUTED
FORMAL_QUALIFICATION / RUNTIME_CORRESPONDENCE / NONVACUITY: PARTIAL / NOT_EXECUTED / PARTIAL
SOURCE_GATES: repository-hygiene / extension-typecheck — see receipts
LIVE_QUALIFICATION=PENDING_OPERATOR
PUSH_RELEASE_VSIX_GUI_LIVE_EXECUTION=NOT_EXECUTED
NEXT=TDP04_ELIGIBILITY_REVIEW_ONLY_AFTER_D1_ACCEPTANCE

EXACT_REOPEN_CONDITION: discharge the 6 residual Dafny errors to `0 errors`, then
execute the Q01–Q09 production-seam witnesses (real coordinator/session-host
discriminator, receipt dedup/conflict, scope/owner negative controls, conservation
with known/unknown partition, overlap timing, bounded privacy/byte budget,
real export route, noninterference) and a correspondence harness over the actual
module outputs; record receipts and manifests here.
