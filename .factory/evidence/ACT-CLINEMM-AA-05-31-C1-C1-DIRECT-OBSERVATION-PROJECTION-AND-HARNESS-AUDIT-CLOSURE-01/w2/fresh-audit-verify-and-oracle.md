# W2 — fresh harness audit/verify, compiled oracle, comparison receipt

ACT-CLINEMM-AA-05-31-C1-C1-DIRECT-OBSERVATION-PROJECTION-AND-HARNESS-AUDIT-CLOSURE-01

Toolchain: repository-pinned Dafny **4.11.0** (`/run/current-system/sw/bin/dafny`),
Node 24.19.0, Bun 1.4.4.

## 1. Frozen-base digest equality

Verified byte-identical to the frozen C1 base (see w0 table): model
`88ffb582…c42087d`, correspondence harness `ded554ab…73d16cfa`, imported parent model
`6f0bb227…a205ca37`, parent harness `ae550985…0ec8d1750`. The comparator
(`08e44240…f97186016`) and mutation driver (`9b0c105c…b145f9653`) were used unchanged
from the C1 evidence directory. No proof, assumption, mutant or oracle text was edited.

## 2. FRESH harness audit — the receipt C1 was missing

```
$ dafny audit aa0531c1.correspondence-harness.dfy
Dafny auditor completed with 0 findings

Dafny program verifier did not attempt verification
AUDIT_EXIT=0
```

Zero findings, exit 0. An audit is NOT a verification result; the verify receipts below
are separate.

## 3. FRESH verification (inherited receipts re-confirmed on unchanged bytes)

```
$ dafny verify aa0531c1.correspondence-harness.dfy      # includes the imported closure
Dafny program verifier finished with 1 verified, 0 errors      VERIFY_HARNESS_EXIT=0
$ dafny verify aa0531c1.generic-prerequisite-verification-composition.dfy
Dafny program verifier finished with 67 verified, 0 errors     VERIFY_MODEL_EXIT=0
$ dafny audit aa0531c1.generic-prerequisite-verification-composition.dfy
Dafny auditor completed with 0 findings                        AUDIT_MODEL_EXIT=0
```

## 4. Compiled oracle (unchanged harness)

```
$ dafny run --target:py aa0531c1.correspondence-harness.dfy    RUN_EXIT=0
```

Emitted **35** keyed model rows = 29 mandatory + 6 MODEL_ONLY
(`w2/oracle-rows.txt`, raw log `w2/oracle-run-raw.log`). No oracle change was made to
match observations. The generated `…-py/` build directory is an ephemeral artifact and
was removed; it is not part of the committed tree.

## 5. Comparison receipt (unchanged C1 strict typed comparator)

Fresh observed rows (`w1/observed-rows.txt`, 29 unique mandatory rows) against the fresh
oracle (`w2/oracle-rows.txt`):

```
$ python3 <C1>/w3/compare-rows.py oracle-rows.txt observed-rows.txt receipt.json
baseline_green=True matched_cases=29 matched_fields=234
value_controls=12/12 structural_controls=9/9 BASE_RESTORED_GREEN=True
COMPARE_EXIT=0
```

- 29 matched primary cases, **234 matched fields**, no missing / extra / duplicate /
  malformed / schema / type / mismatch residue.
- The 6 MODEL_ONLY keys are separately excluded and are NOT in the observed set; the
  `ctl-model-only-row-promotion` control confirms a promoted model-only row is rejected
  as fabricated.
- Value controls 12/12, all rejected at the intended field, including
  `ctl-read-accepteddelta-0to1` (read `acceptedDelta` sensitivity with every other field
  unchanged), the measured attempt/start controls, and
  `ctl-readiness-promoted-to-completion`.
- Structural controls 9/9. Baseline restored green after all controls.
- Comparator controls alone do NOT validate collection; the W1 measured projection is
  the mandatory counterpart.

## 6. Inherited mutant evidence identity

Reused without rerun, bound by byte-identical model/parent digests:
`MUTANTS_TOTAL=25 MUTANTS_KILLED=25 MUTANTS_FAILED=0`, `BASE_RESTORED_GREEN=True`,
`PARENT_UNCHANGED=True` (`.factory/evidence/ACT-CLINEMM-AA-05-31-C1-…/w2/mutants.log`).
