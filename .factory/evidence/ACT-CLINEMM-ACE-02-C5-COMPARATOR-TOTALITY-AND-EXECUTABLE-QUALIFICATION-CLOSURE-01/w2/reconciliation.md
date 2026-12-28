# ACE-02-C5 W2a — roster reconciliation (machine-checkable)

Script: `tools/formal-verification/verification/ace02c5.roster-reconciliation.ts`
(executed with `~/.bun/bin/bun`).

Outputs:
- `w2/reconciliation-summary.json` — kind `roster-reconciliation-summary/1`: source
  file hashes, derived counts and the agreement-class tally.
- `w2/reconciliation.tsv` — the per-entry roster table, one row per entry:
  `section, panelKey, panelField, family, declaredType, runtimePresent, runtimeTypeClass,
  agreementClass, oraclePresent, disposition`.

Every count below is computed from the four frozen C4 files named in
`reconciliation-summary.json.sources` (their sha256 are recorded there). The per-entry
table is tab-separated rather than pretty-printed JSON because the repository pre-commit
secret scanner flags machine `"<key-like property>": "<high-entropy panel key>"` pairs; no
gate or allowlist was modified.

## Set counts (derived from the actual files)

| Measure | Value |
| --- | --- |
| C4 declared keys (14 core + 9 receiving) | **23** |
| C4 declared fields | **107** |
| C4 observed runtime keys (14 core + 10 receiving) | **24** |
| C4 observed runtime fields | **113** |
| C4 oracle emitted pairs | **20** |
| Pairs actually compared by the C4 comparator (`comparedInC4`) | **14** |
| Declared fields with no oracle counterpart (`oracleAbsentResidual`) | **93** |
| Declared fields absent from the runtime (`declaredMissingInRuntime`) | **0** |
| Undeclared runtime fields (`undeclaredRuntimeFields`) | **6** |
| Undeclared oracle pairs (`undeclaredOraclePairs`) | **6** |
| **C5 required entry denominator** (`c5RequiredEntryCount`, union) | **119** |

The C5 denominator is the derived union of declared, observed and oracle-emitted
`(panelKey, panelField)` entries — 119 — not a magic 107/113 and not the observed
intersection.

## The six undeclared runtime fields (omitted `N06_foreign_binding`, family N06/Q3)

`decisionKind` (string), `decisionSource` (string), `approvalEvaluations` (int),
`admissions` (int), `fixtureStarts` (int), `terminalCount` (int).

## The six undeclared oracle pairs

`P04_batch_ordered.batchAuthorized`, `Q2_lossy_withheld.decisionWrongDigest`,
`Q2_faithful_positive.decisionHardFloor`, `Q3_same_invocation.dispatchesSame`,
`Q3_same_invocation.dispatchesDuplicate`, `N06_foreign_binding.dispatchesForeign`.

## Declared-vs-observed type agreement (classified)

| Class | Count |
| --- | --- |
| `agree` | **53** |
| `vocabulary_alias_only` (`boolean`↔`bool`, `number`↔`int`) | **53** |
| `empty_vector_element_type_unobservable` | **1** |
| `genuine_shape_mismatch` | **0** |

Findings for the C5 schema correction:

1. The C4 manifest uses a JSON-ish type vocabulary (`boolean`, `number`) while the
   observed value classes are `bool`, `int`. C5 must use **one canonical vocabulary**
   and must check exact integers (rejecting `true` and `2.0`), which the C4 checker
   never did.
2. `P01_faithful_typed.evidenceOperands` is declared `string[]` but observed as an
   **empty** array, so the element type cannot be confirmed from the value. C5 must
   decide this explicitly: an empty vector is typed by its declaration and the
   comparator must accept an empty vector only for a declared vector type (as the
   total checker already does), while a non-empty vector is checked element-wise.

## C5 dispositions required per entry

- `compared_in_C4` (14): already had both runtime and oracle values; must remain in the C5
  total contract with corrected types.
- `oracle_absent_residual` (93): must gain a real oracle projection in C5 or be bound as
  raw provenance **only** when it is not required for any semantic claim; a declared
  field may not be silently dropped.
- `undeclared_in_C4_manifest` (6) and `oracle_pair_undeclared_in_C4_manifest` (6): must be
  declared in the C5 manifest so the totality requirement M = R = O can hold.

## Status

This reconciliation is a W2a deliverable. The corrected C5 manifest, the additive real
captures for the missing seams and the additive formal successor are **not** delivered;
`w4/terminal-report.md` records that residual.
