# C10 W5 (CTX-CONSUME) — external CTX owner phase observed and independently validated

Status: PARTIAL ACT EVIDENCE for item `c10-ctx-consume` — the owner SEGMENT phase
is admissible; the incumbent consuming composed route and the owning conservation
result were **not** executed in this session.
Classification: REAL_PRODUCTION_SEAM observation of another ACT's evidence; C10
wrote nothing into that root and produced no owner manifest.

## 1. Current authoritative owner (versioned later than C9's observation)

`tools/formal-verification/verification/ctx01c2.composed.campaign.ts:41`:

```
export const CTX01C2_EXECUTION_OWNER_ACT_ID =
  "ACT-CLINEMM-CTX-01-C8-EMPTY-DIAGNOSTIC-ARTIFACT-AND-NATIVE-CURRENT-CLOSURE-01"
export const CTX01C2_COMPOSED_EVIDENCE_ROOT =
  `.factory/evidence/${CTX01C2_EXECUTION_OWNER_ACT_ID}`
```

This is a legitimately **versioned successor** of the C7 owner that C9 recorded
(`ACT-CLINEMM-CTX-01-C7-SOURCE-BOUND-SEGMENT-AND-NATIVE-CURRENT-CLOSURE-01`). It
was NOT relabelled from prior C6/C7 evidence.

## 2. The owner evidence root exists (foreign untracked data, left untouched)

`.factory/evidence/ACT-CLINEMM-CTX-01-C8-EMPTY-DIAGNOSTIC-ARTIFACT-AND-NATIVE-CURRENT-CLOSURE-01/`

This is the SAME untracked directory recorded at W0 and repeatedly left
untouched. It is owned by the CTX ACT, not by C10; C10 only READ it.

Observed structure (read-only):

```
segment-plan.json
segments/seg-01/attempt-1/{manifest.json,runner-out.json,campaign.stdout.bin,campaign.stderr.bin,raw/M01..M03/...}
segments/seg-02/attempt-1/… (M04..M06)
segments/seg-03/attempt-1/… (M07..M09)
segments/seg-04/attempt-1/… (M10..M12)
segments/seg-05/attempt-1/… (M13,M14)
```

**Exactly one** `attempt-1` per planned segment; no second attempt, no missing
segment.

## 3. Plan identity (observed)

```json
{
 "schema": "CTX01C5_C1_MODEL_SEGMENT_PLAN",
 "schemaVersion": "1.0.0",
 "planId": "40ee9cb4a991f7957bc0b4845f0aee6153613588e59ff8c53971379a9e31ed48",
 "executionOwnerAct": "ACT-CLINEMM-CTX-01-C8-EMPTY-DIAGNOSTIC-ARTIFACT-AND-NATIVE-CURRENT-CLOSURE-01",
 "subjectId": "ctx01c2.bounded-context-accounting",
 "scope": "CTX01_C2_BOUNDED_LIFETIME_COVERAGE_CAPACITY_AND_NATIVE_CURRENT_COMPOSED_QUALIFICATION",
 "qualifyingCommit": "e5bb1bee096d8fffe704e9ea6cef17b7d95c2c5e",
 "qualifyingTree": "231e24fb81af676fef9588dc643c2c6823ebf286",
 "closureFingerprint": "99258273de8133828264325f447a0a027c37caf09e6ac2e9adc5ede7242c8323",
 "segments": [
  {"segmentId":"seg-01","mutantIds":["M01","M02","M03"]},
  {"segmentId":"seg-02","mutantIds":["M04","M05","M06"]},
  {"segmentId":"seg-03","mutantIds":["M07","M08","M09"]},
  {"segmentId":"seg-04","mutantIds":["M10","M11","M12"]},
  {"segmentId":"seg-05","mutantIds":["M13","M14"]}
 ]
}
```

## 4. Validation through the INCUMBENT consuming validators (not a hand check)

Executed with the repo-pinned bun against the real disk bytes:

| Incumbent validator | Observed result |
| --- | --- |
| `ctx01c5ValidatePlanCoverage(plan)` | `ok true`, `reasons []` |
| `ctx01c6ValidateSegmentEvidenceFromDisk(manifest, plan, receivingRoot)` seg-01 | `ok true`, `manifestOk true`, `reasons []`, **8** artefacts re-read and re-hashed |
| … seg-02 | `ok true`, `manifestOk true`, `reasons []`, **8** artefacts |
| … seg-03 | `ok true`, `manifestOk true`, `reasons []`, **8** artefacts |
| … seg-04 | `ok true`, `manifestOk true`, `reasons []`, **8** artefacts |
| … seg-05 | `ok true`, `manifestOk true`, `reasons []`, **6** artefacts |
| `ctx01c5AggregateAcceptedSegments(manifests, plan)` | `ok true`, `reasons []`, aggregate **total 14**, **detected 14** |

Every bound artefact was re-read from the receiving root and hashed from its
ACTUAL bytes (the validator returns performed artefact re-reads, not a
self-asserted list). The aggregate is the complete **14-record model-mutant
aggregate** (`M01..M14`, one record each) — an aggregate of model-mutant
records, never a test count.

## 5. What is NOT established (honest remaining predicates)

* The incumbent composed **consuming** route
  (`ctx01c2.composed.campaign.ts`) has **not** been executed against this
  evidence in this session, so there is no observed accepting composed verdict.
* The **owning conservation** result (CTX 13 cases / 37 model-derived rows /
  37 production field matches / the owning test suites) was **not** executed
  here.
* C10 therefore claims the owner segment phase only. It produced no owner
  manifest, wrote nothing into the owner root, and did not treat another
  subject's CURRENT as evidence.
