# W3 — strict comparator admission (four P0 repairs + bounded exact contract)

ACT: ACT-CLINEMM-ALM-02-C3-EXACT-APPROVAL-OBSERVATION-AND-HOST-QUALIFICATION-CLOSURE-01
Item: c3-strict-correspondence
Subject: ea25b6f910b600340c798f7cb49fa9cb8453733b (tree bcef4d16c297774c64d61de3cf3f78cb0bdbbbd8)

## STEP 1 — X01..X04 reproduced RED against the UNMODIFIED frozen C2 evaluator

`tools/formal-verification/verification/alm02c3.c2-red-repro.ts` reads the committed C2
runner (`alm02c2.correspondence-run.ts`, sha256 c66f565f43fc7ff0cb2a894e10587c303a352986a0e78c5f224228fe8ac54163,
UNCHANGED), extracts `topLevelKeys`, `hasDuplicateJsonProperty` and `evaluate` VERBATIM,
strips only TypeScript type annotations and executes the SAME body in memory. The accepted
C2 runtime E values (E2/w3/rows-repaired.jsonl, 13 rows) are supplied as FIXED oracle inputs
(sensitivity method) so the E comparisons cannot mask a V/structural defect.

Result: RED_CONFIRMED 4/4 — all four invalid inputs returned ok=true / cause exact_match.
(RED output: E3/w3/c2-red-repro.txt)

| case | defect cause in the frozen C2 evaluator |
| --- | --- |
| X01 decline counted as consent | V4 compares `starts > Number(row.operatorActions ?? 0)`; the counter counts a DECLINED interaction as an approval |
| X02 string coercion | `Number("1")` coerces a string |
| X03 escaped duplicate decoded key | `topLevelKeys` copies the escape as `raw[j+1]` ("u0063ards"), so the decoded-codepoint duplicate is invisible; JSON.parse keeps the last value |
| X04 extra foreign oracle row | the evaluator iterates only `manifest.eRoster` and never rejects an oracle-only key |

## STEP 2 — versioned C3 strict comparator (additive)

`tools/formal-verification/verification/alm02c3.strict-comparator.ts` — versioned, additive;
the frozen C2 comparator and receipt are untouched. Strict JSON tokenizer (decoded duplicate
object properties rejected at every depth, escaped spellings included), exact key/type/enum/
nonnegative-integer validation with NO coercion and NO missing-field-as-zero default, emitted
== declared roster equality, and the exact-approval trace relation.

FOUR NAMED GUARDS (each independently ablatable):
- `strictDecodedKeys` — decoded duplicate property names (X03)
- `noNumericCoercion` — no Number(string) / NaN / fraction (X02)
- `rosterExactOracle` — exact roster equality, reject oracle-only keys (X04)
- `exactApprovalGuard` — a carded start requires an exact, identity-bound, positively
  approved occurrence; the interaction count is NEVER an approval (X01)

## STEP 3 — GREEN + single-site necessity ablations

`alm02c3.w3-guards.ts` over the OBSERVED C3 rows (E3/w2/rows-c3-w2.jsonl):
- NORMAL admission: ACCEPTED on the observed rows.
- X01 -> `v_exact_approval_required:C3-AP2.decline`; ablate only `exactApprovalGuard` -> ACCEPTED (violating trace survives).
- X02 -> `no_numeric_coercion:explicitApprovals:C3-AP1.approve`; ablate only `noNumericCoercion` -> ACCEPTED.
- X03 -> `duplicate_json_property`; ablate only `strictDecodedKeys` -> ACCEPTED.
- X04 -> `roster_oracle_only_key:ZZZ.foreign`; ablate only `rosterExactOracle` -> ACCEPTED.
All four ablations discriminate. (output: E3/w3/w3-guards.txt)

## STEP 4 — structural control roster

`alm02c3.w3-controls.ts`: bad enum, fractional count, wrong type, duplicate row,
missing field (no default-zero), extra row, missing row — ALL rejected by intended cause.
(output: E3/w3/w3-controls.txt)

## NOT CLAIMED / OUTSTANDING

- Compiled verified Dafny V relations, Dafny verify + audit, the 11 renewed C2 semantic
  mutants and the C3 semantic mutants: W4 (c3-formal-executable) — NOT done here.
- Committed-Git-blob provenance binding of the comparator/capture/child status digests,
  child-failure/partial-emission and provenance/subject/output-drift controls: PARTIAL —
  the C3 comparator does not yet bind child digests to committed blobs.
- Canonical host gates (repository-hygiene, extension-typecheck) and the evidence seal: W5.

## Axis

PRODUCTION_DELTA = NONE (qualification-only additions).
