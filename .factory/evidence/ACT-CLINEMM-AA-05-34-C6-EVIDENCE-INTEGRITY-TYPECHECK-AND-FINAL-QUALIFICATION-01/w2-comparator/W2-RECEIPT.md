# AA-05-34-C6 W2 — comparator Q1 RED/GREEN receipt

Subject (ENTRY): debcd33f5345c461702bb969855a5e146cf25890 (clean).
New additive comparator: `tools/formal-verification/verification/aa0534c6.strict-comparator.ts`
(the frozen C5 comparator `aa0534c5.strict-comparator.ts` is left unchanged).

## RED (unmodified C5 comparator c00b56d3...)

`q1-red.ts` ran the unmodified C5 comparator via Bun against Git-blob copies of the
C5 runtime envelope + oracle in an authorized `/tmp` scratch reproducing the
comparator's relative layout (command job cmd_my6fl0qiy0b7t8yx). Observed:

| id | family | exit | baselineOk |
| --- | --- | --- | --- |
| BASELINE | baseline | 0 | true |
| Q1a_dup_row_identical | Q1a | 0 | true |
| Q1a_dup_row_conflicting_masked | Q1a | 0 | true |
| Q1b_foreign_run_only | Q1b | 0 | true |
| Q1b_foreign_invocation_only | Q1b | 0 | true |
| Q1b_foreign_both | Q1b | 0 | true |
| Q1c_zero_digests | Q1c | 0 | true |
| Q1c_one_wrong_digest | Q1c | 0 | true |
| Q1c_extra_subject_key | Q1c | 0 | true |
| Q1c_missing_subject_key | Q1c | 0 | true |
| Q1d_dup_rowcount_property | Q1d | 0 | true |
| Q1d_dup_fields_identical | Q1d | 0 | true |
| Q1d_dup_fields_conflicting_masked | Q1d | 0 | true |

All four Q1 families were FALSE ACCEPTS (exit 0, baseline.ok=true) with the
unmodified C5 comparator.

## GREEN (corrected comparator aa0534c6.strict-comparator.ts)

`q1-controls.ts` drove the corrected comparator entrypoint via a subprocess against
a self-consistent scratch evidence set (test-owned subject files + independent
manifest + independent receipt + oracle copy + baseline envelope built from the
frozen C5 envelope structure). Command job cmd_my6fndevo9a1seao. Observed:

- BASELINE: exit 0, baseline.ok=true, allControlsOk=true, controlCount=35, no
  admission/binding errors.
- BASELINE_RESTORED: exit 0, baseline.ok=true, allControlsOk=true.
- Every perturbation exited 1 with its intended cause present:

| id | family | expect (intended cause) | exit | intendedFound |
| --- | --- | --- | --- | --- |
| Q1a_dup_row_identical | Q1a | duplicate_row_key | 1 | true |
| Q1a_dup_row_conflicting_masked | Q1a | duplicate_row_key | 1 | true |
| Q1b_foreign_run_only | Q1b | foreign_run_id | 1 | true |
| Q1b_foreign_invocation_only | Q1b | foreign_invocation_id | 1 | true |
| Q1b_foreign_both | Q1b | foreign_run_id | 1 | true |
| Q1c_zero_digests | Q1c | envelope_subject_digest_mismatch | 1 | true |
| Q1c_one_wrong_digest | Q1c | envelope_subject_digest_mismatch | 1 | true |
| Q1c_extra_subject_key | Q1c | envelope_subject_key_set_mismatch | 1 | true |
| Q1c_missing_subject_key | Q1c | envelope_subject_key_set_mismatch | 1 | true |
| Q1d_dup_rowcount_property | Q1d | duplicate_json_property | 1 | true |
| Q1d_dup_fields_identical | Q1d | duplicate_json_property | 1 | true |
| Q1d_dup_fields_conflicting_masked | Q1d | duplicate_json_property | 1 | true |
| TAMPERED_envelope_digest_active | digest | envelope_digest_mismatch | 1 | true |
| RECEIPT_foreign_run | receipt | receipt_foreign_run_id | 1 | true |

Payload corruptions (Q1a/Q1b/Q1c/Q1d) updated the test-owned expected envelope
digest ONLY in the corrupted copy so the full file-digest check could not mask the
duplicate-property/row/identity/subject validators. The TAMPERED control kept the
expected digest unchanged, proving the full envelope-digest validation is active.

## Comparators note
The 35 in-process controls include the 28 preserved C5 control names plus repaired
binding/payload controls: `X_foreign_runId` now acts on a REAL nonempty foreign
runId (previously it blanked the run) and `X_absent_subject` acts on a real empty
subject; `X_family_mismatch` acts on a real family field.
