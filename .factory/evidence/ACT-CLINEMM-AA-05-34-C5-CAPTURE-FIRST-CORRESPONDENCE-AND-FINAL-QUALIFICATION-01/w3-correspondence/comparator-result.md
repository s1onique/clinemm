# W3 — strict value comparator: 47/47 GREEN + 28 controls rejected

ACT: AA-05-34-C5 W3 (`c5-correspondence`).
Comparator: `tools/formal-verification/verification/aa0534c5.strict-comparator.ts`
(run with Bun 1.4.4, job `cmd_my6emdyw0i1sabvj`, child exit 0).

Two INDEPENDENT sets compared:
- **runtime** (W1 capture): `w1-runtime/envelopes/DNE_RUNTIME/envelope-aa0534c5-w1-dne-run-2026-12-28t02.json`
  (capture job `cmd_my6ecuhv6g1e3ndz`; runId/invocationId/subject bound).
- **oracle** (compiled C5 harness `aa0534c5.correspondence-harness.dfy`, run
  `dafny run --target:py`, job `cmd_my6ekuo36wpf72q6`, 5 verified/0 errors):
  rows persisted at `w3-correspondence/c5-oracle-rows.txt`.

The oracle emitted every field through the VERIFIED C5 adapter
(`C5Project`/`C5StatusReason`/`C5OutcomeReason`, conservation carrier
`C5FromC4`, exact-integer `NatStr`). No runtime value is copied into the oracle.

## Baseline (GOOD) result

```json
{ "ok": true, "matchedKeys": 47, "fieldComparisons": 161,
  "perFamily": { "D": { "keys": 7, "fields": 29 },
                 "N": { "keys": 25, "fields": 73 },
                 "E": { "keys": 15, "fields": 59 } },
  "oracleParseErrors": [], "familyErrors": [], "bindingErrors": [] }
```

47/47 keys agree on every declared field; the 25-key reason/cardinality/
absence mismatches of the W3 RED are resolved by the narrow C5 successor and
production rendering. Zero required mismatch/missing/incomparable.

## Sensitivity controls — 28/28 rejected for the intended cause

`allControlsOk: true`, `controlCount: 28`. Intended causes matched exactly:

| Control | Intended cause | Sample |
| --- | --- | --- |
| C01_ready_flip_up | value_mismatch | E02 readiness UNKNOWN→KNOWN_AVAILABLE |
| C01_ready_flip_down | value_mismatch | E01 readiness KNOWN_AVAILABLE→UNKNOWN |
| C02_duplicate_key | duplicate_key | D01 duplicated |
| C03_conflicting_duplicate | duplicate_key | D01 conflicting duplicate |
| C04_missing_row | missing_key_oracle | N01 removed |
| C05_bool_as_int | type_mismatch | D01.catalogued true→1 |
| C06_absent_vs_false | type_mismatch | N01 flag false→"false" |
| C07_count_as_bool | type_mismatch | D06.catalog_size 6→true |
| C08_undeclared_field | field_extra_oracle | D01 extra field |
| C09_malformed_property | malformed | D01 missing "=" |
| C10_unexpected_key | unexpected_key | ZZ99 |
| X_wrong_valid_reason | value_mismatch | N08 reason→other token |
| X_cardinality_6_to_5 | value_mismatch | D06 catalog_size 6→5 |
| X_saturation_2plus | bad_int | D06 catalog_size→"2+" |
| X_attempts_falsify | value_mismatch | N08 attempts 0→1 |
| X_starts_falsify | value_mismatch | E01 starts 0→1 |
| X_missing_measured_field | field_missing_oracle | E01 attempts removed |
| X_wrong_arm | value_mismatch | E01_BASELINE arm changed |
| X_type_coercion_int_str | type_mismatch | D07.roster_size 6→"6" |
| X_duplicate_field | duplicate_field | E01 readiness duplicated |
| X_wrong_key | unexpected_key | E01→E01X |
| X_foreign_effective_binding_on_ready | value_mismatch | E01 audit reason flipped |
| X_stale_ready_after_revocation | value_mismatch | E04a readiness→KNOWN_AVAILABLE |
| X_forged_acceptance | value_mismatch | N08 reason→positive token |
| X_forged_dispatch_attempts | value_mismatch | N08 attempts 0→2 |
| X_family_mismatch | family_mismatch | D01 family→"Z" |
| X_foreign_runId | absent_runId | runId cleared |
| X_absent_subject | absent_subject | subject cleared |

Negative controls mutate test-owned copies only (in-memory clone of the parsed
oracle set / runtime envelope object); the actual evidence files are untouched.

## Honest coverage note

The 28 controls cover C01–C10 plus the extended value/type/cardinality/absence/
family/binding families. The strict comparator does not (in this pass) model a
separate oracle RECEIPT object or a changed-invocation control; those specific
sub-families are NOT claimed. Everything claimed above was actually observed in
job `cmd_my6emdyw0i1sabvj`.
