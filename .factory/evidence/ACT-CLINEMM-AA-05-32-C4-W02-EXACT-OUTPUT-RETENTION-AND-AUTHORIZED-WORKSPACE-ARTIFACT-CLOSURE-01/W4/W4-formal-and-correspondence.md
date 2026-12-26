# W4 — formal model, verify/audit, semantic mutation, executable correspondence

Artifacts (all additive; the frozen parent model is untouched):
`tools/formal-verification/verification/aa0532c4.w02-exact-output-retention.dfy` (refinement over **bytes**,
`seq<bv8>`; explicitly supersedes the parent's `exportAvailable=false` and string-level stream/byte claims,
which were MODEL expectations, not measured facts) and
`tools/formal-verification/verification/aa0532c4.w02-correspondence-harness.dfy` (compiled oracle that
`include`s the model and prints `AA0532C4_MODEL|key=…` rows computed by the verified relation).
Drivers: `W4/dafny-verify.sh`, `W4/oracle.sh`, `W4/mutation-campaign.py`, `W4/comparator.py`.

## Receipts (pinned Dafny 4.11.0 at /run/current-system/sw/bin/dafny)

| gate | observed |
| --- | --- |
| `dafny verify` model | **28 verified, 0 errors** (exit 0) |
| `dafny audit` model | 0 findings |
| `dafny verify` harness | **1 verified, 0 errors** |
| `dafny audit` harness | 0 findings |
| static no-bypass scan (assume/axiom/extern/verify false) | CLEAN |
| `dafny run --target:py` oracle | exit 0, **10 model rows** |
| mutation campaign | **17 mutants / 17 killed**, baseline restored |
| comparator | baseline **PASS**, 18/18 controls, restore **PASS** |

Logs: `W4/dafny-verify.log`, `W4/oracle-run.log`, `W4/oracle-rows.txt`, `W4/mutation-rows.txt`,
`W4/comparison-rows.txt`.

## Obligations

- **F1** `F1_AdmittedReadDoesNotAdmitWrite`, `F1_RefusalHasZeroStartsAndEffects`,
  `F1_PostWriteFailureMayLeaveResidual` (no universal "failure implies zero effect" claim).
- **F2** `F2_NonTerminalCannotBeComplete`, `F2_DroppedCannotBeComplete`, `F2_StreamIdentityIsDeclared`,
  `F2_CompletedRecordHasNonEmptyOccurrence`.
- **F3** `F3_ExactnessImpliesEqualBytes`, `F3_TruncatedPrefixIsNotExact`,
  `F3_EqualLengthIsNotEqualBytes`, `F3_LossyDecodeCollides`, `F3_DigestAloneCannotSubstitute`.
- **F4** `ExportEligible` conjunction, `F4_ExactMaterializationRequiresConjunction`,
  `F4_ReadAuthorityAddsNoExportPermission`, `F4_ReceiptReplayAddsNoPermission`.
- **F5** `F5_OneScopeIsNotEveryScope`, `F5_ContentIdentityGrantsNoRevert`.
- **F6** `F6_ObservationCannotCreateExecution`, `F6_VerificationCannotRegenerateMissingBytes`.
- Non-vacuity: `PositiveExactRecordExists`, `EmptyCompleteRecordIsValid`,
  `PositiveMaterializationExists`, `PositiveRefusalExists`, `PositivePartialResidualExists`.

External premises declared, not proved: byte capture/decoder, OS kernel/filesystem, realpath/sha256,
process ownership, native containment.

## Semantic mutation (`W4/mutation-rows.txt`)

17 one-site mutants, all KILLED (`exit=4 kind=VERIFICATION`). Mapping: F1 M01 admitted-read→write,
M14 refusal permits mutation, M15 residual erased; F2 M03 running deemed complete, M04 dropped record
complete; F3 M05 complete-without-byte-equality, M06 truncated prefix exact, M07 decoded-only accepted as
raw, M08 digest/count substitutes, M16 empty-record bound; F4 M02 verified reference substitutes for
approval, M09 readback mismatch accepted, M10 missing approval exports; F5 M11 one scope is the snapshot,
M13 content identity grants revert; F6 M12 observation triggers launch, M17 verification regenerates
missing bytes. Baseline restore: `BASELINE_SHA256 = RESTORE_SHA256 =
33b3ca84263e63c011b81a86a6eaa95caf952f0aed5dc6422b0551dee364e910`.

Disclosed self-correction (own harness, not a production defect): the first campaign scored every mutant
SURVIVED because Dafny prints `file(line,col): Error` without the lemma name; the campaign now resolves
each error line to its enclosing `lemma` declaration. No mutant was removed, no assertion weakened.

## Executable correspondence

Model rows (10) come from the compiled verified relation; direct rows (32) are the frozen independently
observed witness rows from W1/W2. Roster partition: **9 matched pairs / 14 units**, **1 model-only**
(`H10_F02_NO_REVERT` — no revert-authority field is projected by the direct witness) and **22 direct-only**
keys each with a per-key reason. Closed enum/type domain per key; no generic success boolean.

`AA0532C4_CMP|result=PASS|units=9|pairs=9|matchedPairs=10|matchedUnits=14|modelOnlyExcluded=1|`
`directOnlyExcluded=22|modelRows=10|directRows=32|failures=0`

All 18 negative controls failed at the intended field/reason: decision flip, start-counter flip,
suppressed positive, decoded codepoint off-by-one, truncation flag flip, materialization outcome flip,
row swap, duplicate key, missing row, extra row, equal invalid enum on both sides, wrong type, malformed
row, scope flip, direct-side flip, direct-only promoted, model-only missing, exact-cap flip. Then the
unchanged baseline passed again:
`SUMMARY|baselineResult=PASS|controls=18|intendedFailures=18|restoreResult=PASS|verdict=PASS`.

Disclosed data hygiene: the direct-row files held re-run appends (a superseded first witness attempt and
a corrected E06 row). One accepted row per accepted key is retained; superseded rows were MOVED to
`W1/rows-superseded-first-attempt.jsonl` and `W2/rows-familyE-superseded.jsonl` (nothing deleted), via
`W1/prune-superseded-rows.py` and `W2/prune-superseded-rows.py`.

Classification: MODEL_ONLY for the relation; a host verifier's opinion is not claimed here and the root
attestation is neither a Dafny nor a native verification.
