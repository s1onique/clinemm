# W1 — four parent-comparator defects: genuine RED, additive repair, strict successor

## 1. RED (reproduced independently, parent comparator loaded IN MEMORY)

`python3 .factory/evidence/<ACT>/W1/repro-defects.py` (raw output: `W1/repro-defects-output.txt`)

Parent comparator SHA-256 `3593931d67e7f5f8ebc21d9d2db71259b4817ffa2893c1b7e0567f07091a4dea` (unchanged).
Sealed parent oracle / direct rows loaded read-only; unchanged input hashes printed by the script:
oracle `7a8e0cef…afd690`, familyAB `56db6045…00e5c2`, familyCDF `a1427710…6f4694`, familyE `14eb8beb…0d449`.

| Defect | Perturbation | Parent outcome | Verdict |
| --- | --- | --- | --- |
| Q1 | baseline only | `pairs=9` yet `matchedPairs=10`; H10 in MATCHED **and** MODEL_ONLY with `PAIR_UNITS[H10]=[]`; `matchedPairs<=pairs` invariant false | REPRODUCED (inflated metric) |
| Q2 | add `bogus=true` to H08 oracle row | `result=PASS`, 0 failures | REPRODUCED (false PASS) |
| Q3 | H10 model-only `canRevert=garbage` | `result=PASS`, 0 failures | REPRODUCED (false PASS) |
| Q4 | D01 `artifactSha256 = 64 zeros`, equality=true, lengths untouched | `result=PASS`, 0 failures | REPRODUCED (false PASS) |
| restore | untouched baseline reloaded | `result=PASS` | restore stable |

SUMMARY line: `Q1_inflated=true|Q2_falsePass=true|Q3_falsePass=true|Q4_falsePass=true|restore=PASS`.

## 2. GREEN (successor strict comparator, additive, ACT-owned)

`W1/strict-comparator.py` (raw output `W1/strict-comparison.txt`).

Baseline on the FROZEN actual data:

```
AA0532C4C1_STRICT|result=PASS|comparedPairs=9|comparedFields=14|matchedPairs=9|matchedFields=14|
modelOnlyExcluded=1|directOnlyExcluded=23|modelRows=10|directRows=32|errors=0
PARSE_ERRORS|model=0|direct=0
SUMMARY|baseline=PASS|controls=39|intendedFailures=39|restore=PASS|verdict=PASS
```

What changed structurally
- MATCHED no longer contains H10: `MLODEL_ONLY = {H10_F02_NO_REVERT}`, and F02 is a declared
  DIRECT_ONLY observation. `matchedPairs == comparedPairs == 9`; a MATCHED entry with an EMPTY
  compared-unit list is a STRUCTURAL failure; MATCHED∩MODEL_ONLY is a STRUCTURAL failure.
- Every row is VALIDATED (matched AND excluded): closed per-key schema, required fields, closed
  enum/type domains, no unrecognised field, no missing field, no coercion. Excluded rows are only
  excluded from the COMPARISON denominator.
- strict parsers: duplicate delimited field names and duplicate JSON keys are REJECTED (never
  last-write-wins); NaN/Infinity, non-object JSON, truncated JSON and unframed rows are STRUCTURAL
  parse errors (never counted as a semantic detection).
- Python `bool` is an `int` subclass and `0 == False`: every check uses `type(v) is …`, so an int
  can never satisfy a bool field (CTL27/CTL28 pin this).
- integrity: artifact rows carry a consistency check (emitted/artifact lengths, 64-hex digest
  syntax, digest agreement, equality assertion, classification, effect count). The comparator
  checks the RECEIPT's redundant fields — it does NOT claim to prove historical bytes (that is the
  witness readback).
- independent counts (never multiplied by duplicate rows/mappings): comparedPairs, comparedFields,
  matchedPairs, matchedFields, modelOnlyExcluded, directOnlyExcluded, modelRows, directRows, errors.

## 3. Controls — 39, one perturbation at a time, each at its intended reason

- CTL01–CTL18: the parent's 18 semantic controls (adapted to the strict comparator; CTL08 is now a
  missing DIRECT row, CTL13's malformed-row control moved to the parser group).
- CTL19 Q2 extra oracle field → `extra-field:model:H08_D01_MATERIALIZATION:bogus`.
- CTL20 Q3 model-only invalid enum → `invalid-enum-or-type:model:H10_F02_NO_REVERT:canRevert`.
- CTL21 Q3 model-only missing field → `missing-field:model:H10_F02_NO_REVERT:revertAuthority`.
- CTL22 Q4 digest conflict → `integrity:D01:digest_conflict`.
- CTL23 length conflict with equality=true → `integrity:D01:length_conflict:emitted=9:artifact=8`.
- CTL24 exact-outcome classification with byteReadbackEqual=false → `integrity:D01:exact_outcome_without_byte_equality`.
- CTL25/26 missing/extra DIRECT field; CTL27/28 bool↔int coercion; CTL29 invalid direct-only enum;
  CTL30 direct deny flip; CTL31 incorrect effect count (`producerStartsObserved=2`);
  CTL32 unequal-with-equal-digests; CTL33 index not conserved.
- CTL34–CTL40 STRUCTURAL parser controls: duplicate oracle field, malformed field, unframed row,
  non-object JSON, NaN, duplicate JSON field, truncated JSON.

Result: 39/39 intended failures; baseline PASS; restore PASS; verdict PASS.

## 4. Projection note (no unlike fixtures collapsed)

H06 compares the model's decoded replacement unit against the direct lossiness classification via an
EXPLICIT typed projection (`decodedIsReplacement`), and H08 compares `outcome=exact_materialization`
against `byteReadbackEqual` via `exactMaterialization`; non-compared fields (e.g. model `byteCount=2`
vs direct `emittedBytes=9`, H06 `byteCount=1` vs C04 `emittedBytes=4`) are DECLARED non-compared, not
compared. No missing field was invented on the parent direct rows. F02 is preserved as its own direct
observation; indexUnchanged is never paired with canRevert.
