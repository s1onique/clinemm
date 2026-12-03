# W4 — Canonical ledger records and the whitespace batching decision

**Work item:** `W4-EVIDENCE-RECONCILIATION`
**Authority mode:** `LEDGER_AUTHORITATIVE`
**Ledger root:** `.leamas/ledger`
**Additional live provider requests:** **ZERO**
**Production source delta:** **NONE**

## 1. The canonical ledger records of this amendment

Every mutation was made through the `leamas` CLI. No file under
`.leamas/ledger/` was hand-edited.

| Record | Kind | Purpose |
|---|---|---|
| `MM-RG-01A-EVIDENCE-COMPUTATION-CORRECTION` | decision | Records that the MM-RG-01 quantitative aggregates and causal claims are superseded by the corrected aggregation: the five aggregation defects, the measurement-authority reclassification, the H5 reclassification, the nine retractions, the 88/68 request accounting, and the standing dispositions (native-effort ACCEPTED, MM-RG-02 NOT_AUTHORIZED, symptom NOT_REPRODUCED, continuation GO). Bound to `EPIC-CLINEMM-IECR/DOG-03`. |
| `MM-RG-01A-MM-RG-02-NOT-AUTHORIZED` | decision | Records that MM-RG-02 REMAINS NOT_AUTHORIZED after the correction, that the native-effort qualification REMAINS ACCEPTED, that the original symptom REMAINS NOT_REPRODUCED, and that the bounded original-incident evidence continuation remains GO on the corrected harness boundaries. Bound to `EPIC-CLINEMM-IECR/REC-11`. |
| `MM-RG-01A-CORRECTED-AGGREGATION-SEMANTICS` | knowledge | Points at the corrected comparison and records the seven aggregation semantics (grouping, summation, missing-usage preservation, the primary metric, coverage reporting, pooling rules, reference values) for reuse by any successor. Bound to `EPIC-CLINEMM-IECR/DOG-03`. |
| `MM-RG-01A-CORRECTED-COMPARISON` | evidence (live_qualification, verified) | The corrected arm comparison, bound to the live-comparison criterion. |
| `MM-RG-01A-CAUSAL-SCOPE` | evidence (review, verified) | The retraction list and the corrected hypothesis dispositions, bound to the live-comparison criterion. |
| `MM-RG-01A-MEASUREMENT-AUTHORITY` | evidence (review, verified) | The observation reclassification and the harness reuse limits, bound to the live-comparison criterion. |
| `MM-RG-01A-REQUEST-ACCOUNTING` | evidence (review, verified) | The 88/68 request accounting, bound to the live-comparison criterion. |
| `MM-RG-01A-LEDGER-RECORDS` | evidence (review, verified) | This record, bound to the live-comparison criterion. |
| `ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01-AMENDMENT-A` | ACT record | The terminal ACT verdict of this amendment, with the terminal disposition `NATIVE_EFFORT_QUALIFIED_ORIGINAL_INCIDENT_UNRESOLVED`. |

### The superseded quantitative association

The predecessor's terminal report `exit-report.md` was bound to the
live-comparison criterion through the evidence record
`MM-RG-01-LIVE-ARM-QUALIFICATION`. That criterion is exactly the one whose
quantitative content is superseded: the report's reasoning-volume ranges, its
wall-time metric, its executable-acceptance counts and its request total are
the retracted claims R4–R7.

The **association** is therefore **withdrawn** through the canonical
mechanism (`leamas ledger evidence withdraw`), with the reason recorded. The
artifact's identity, bytes, digest and the historical association are
**conserved** — the withdrawal is recorded in the item's history, it is not a
deletion. The corrected evidence above is bound to the same criterion, so the
criterion remains established by admissible, verified evidence.

The predecessor's other evidence records — the wire-serialization
(`MM-RG-01-NATIVE-SERIALIZATION`), path-conservation
(`MM-RG-01-PATH-CONSERVATION`), none-and-omission
(`MM-RG-01-NONE-AND-OMISSION`) and conservation (`MM-RG-01-CONSERVATION`)
witnesses — are **NOT withdrawn**: they establish the structural wire
contract, which this amendment does not disturb.

## 2. The whitespace batching decision

`git diff --check 31c1b59a614464e8951fe3f48c8f05a29cb791a1 d69a756347f2589cbb4fc10fbd614c5c68fc1139`
reported exactly **four** whitespace diagnostics, all of the same class
("new blank line at EOF"), all introduced by the predecessor ACT:

| # | File | Frozen? | Disposition |
|---|---|---|---|
| 1 | `.factory/acts/ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01.md` | yes — the predecessor ACT's canonical record | **PRESERVED** |
| 2 | `.factory/evidence/ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01/exit-report.md` | yes — published in the predecessor's `SHA256SUMS` | **PRESERVED** |
| 3 | `.factory/evidence/ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01/verification.md` | yes — published in the predecessor's `SHA256SUMS` | **PRESERVED** |
| 4 | `sdk/packages/llms/src/tests/provider-live-minimax-reasoning-arms.test.ts` | no — a TEST/qualification artifact, not published in any frozen manifest | **BATCHED (FIXED)** |

The batch was applied to the **one** diagnostic whose repair does **not**
disturb frozen evidence: diagnostic #4, in the live-harness test artifact.
The other three are inside bytes whose SHA-256 digests are **published** in
the predecessor's own `SHA256SUMS` manifest (diagnostics #2 and #3) or in the
predecessor's canonical ACT record (diagnostic #1). Repairing them would
change published digests and mutate the historical record of a closed ACT, so
they are **deliberately preserved** and recorded here instead.

After the batch, `git diff --check` over the amendment's working tree is
**clean** (exit 0), and the frozen predecessor manifest still verifies
**12/12 `OK`** — the batch disturbed no frozen evidence.

## 3. What was deliberately NOT repaired

- The unrelated **Leamas gate-summary schema** defect (`.factory/gate-summary.json`
  still carries the previous ACT's `act_id` and `implementation_subject_head`).
  It is out of scope for this amendment and is **NOT** repaired here.
- The predecessor ACT's canonical record, its terminal report and its
  verification record — preserved byte-for-byte.

## 4. The amendment's own integrity manifest

`.factory/evidence/ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01-AMENDMENT-A/SHA256SUMS`
covers every artifact of this amendment's evidence directory and verifies with
`shasum -a 256 -c SHA256SUMS` (all `OK`).
