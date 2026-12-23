# ACT-CLINEMM-DHP-03-03-C1 — pressure lineage and admission correspondence closure

Terminal disposition: **D1 DHP03_03_C1_PRESSURE_LINEAGE_CORRESPONDENCE_CLOSED**
(scope: bounded production-correspondence closure of the two DHP-03-03 lineage evidence
gaps; NOT live qualification and NOT tokenization accuracy).

Parent: `ACT-CLINEMM-DHP-03-03-PREDICTIVE-CONTEXT-PRESSURE-PROJECTION-01` (D1). Its completed
direct-estimate shadow feature is preserved unchanged.

## Purpose and the two source-confirmed findings

DHP-03-03 left two evidence gaps (not evidence of live incorrect provider dispatch):

1. **Historical observation provenance** — the observed prior quantity entered the seam as a
   bare scalar `previousRequestInputTokens`, labelled `PROVIDER_REPORTED_PREVIOUS_REQUEST`,
   while the projection `scope` is the CURRENT preparation's route/model. That is not enough to
   establish the provenance of a known historical observation across legitimate scope changes.
   A scalar may be valid as an unjoined historical context observation but must never be treated
   as a certified receipt or implicitly attributed to the next request's route/model.
2. **Actual admission vs compaction decline** — R6's "denied" candidate is a compaction STRATEGY
   DECLINE (`shouldCompact=false`), not a demonstrated refusal of physical provider submission.

## Entry custody (W0)

- ENTRY_HEAD `25ae2d6d1db2749732e1fd48a6e8956d4489edff` / ENTRY_TREE
  `845ab5afca19c9f76de455bc716cf68ec0c2dd52`, branch `main`, clean tracked tree at entry.
- Protected stash `stash@{0}` (`SEP01-baseline-vscode`) preserved; four prunable foreign
  worktrees untouched; no fetch/switch/merge/integration.
- Parent DHP-03-03 evidence root verified **16/16 OK**; DHP-02-C6 evidence root verified
  **16/16 OK** (canonical snapshot SHA-256
  `88399856484b7443d68310271631dd7d9d57bb257d8f61992be8d47abd15ac0a`). Parent snapshots and
  evidence preserved byte-identically (not modified by this ACT).

## W1 — findings and discriminators

### 1. Historical observation provenance — REPRODUCED (RED) and repaired

Bounded additive change (no estimate/arithmetic change):
- `sdk/packages/shared/src/runtime/predictive-context-pressure.ts` gains
  `PredictiveObservedProvenanceStatus` (`CERTIFIED_PRIOR_RECEIPT` | `UNJOINED_PRIOR_OBSERVATION`
  | `UNKNOWN`), `PredictiveObservedProvenance`, `PredictiveObservedReceipt`; an optional input
  `observedReceipt`; and a required output field `observedProvenance` kept SEPARATE from `scope`.
- shared barrel `sdk/packages/shared/src/index.ts` exports the new types.
- `sdk/packages/core/src/extensions/context/compaction.ts` seam wires NO `observedReceipt`
  (the seam has no attributable prior receipt identity) ⇒ provenance is `UNJOINED`, fail-closed.

Provenance is bound to a certified receipt identity ONLY when one is supplied; never manufactured
from the numeric value, the candidate identity/scope, chronology or the current route. The
historical receipt keeps its OWN route/model scope. `sameScopeAsCurrent` is established only when
CERTIFIED and both scopes are known.

RED probe (before edit, 4/4 failed): `sdk/packages/core/src/extensions/context/compaction.dhp0303c1.provenance.probe.test.ts`
(`raw/w1-provenance-probe-red.log`). GREEN after (4/4 passed, `raw/w1-provenance-probe-green.log`).

### 2. Actual admission vs compaction decline — REUSED, scope corrected

- Reused the unchanged production HAA-04-03-C7 real runtime offline admission/submission witness
  (`apps/vscode/src/sdk/__tests__/haa0403c7-final-submission-lineage.witness.test.ts`) —
  **6/6 passed** (`raw/haa0403c7-real-admission-submission-witness.log`): C7-ROW1 an admitted
  preparation yields ONE certified attempt; C7-ROW3 a denied physical attempt (ceiling) emits NO
  submission observation; C7-ROW2 an evaluated-but-unsubmitted preparation advances no lineage.
- Added a minimal projection-observation companion at the real boundary
  (`sdk/packages/core/src/extensions/context/compaction.dhp0303c1.admission.witness.test.ts`,
  **2/2 passed**, `raw/w1-admission-witness.log`): the real compaction seam produces the projection
  observation for a compaction decline; the real HAA-04 capture records it `submitted=false`; only
  a certified `observeSubmittedRequestLineage(attemptId)` makes `submitted=true`; a FOREIGN task
  scope cannot bind (fail-closed).
- **Corrected R6 classification**: R6's `shouldCompact=false` is a compaction decline, not a
  denied provider submission. The accepted compaction-shadow witness is preserved and relabelled;
  it is not admission/attempt lineage.
