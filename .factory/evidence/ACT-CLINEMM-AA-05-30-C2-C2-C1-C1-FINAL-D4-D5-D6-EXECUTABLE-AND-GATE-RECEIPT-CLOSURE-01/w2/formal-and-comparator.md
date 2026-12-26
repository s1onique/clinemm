# W2 — formal receipts, oracle, successor comparator and controls

## 1. Fresh repository-pinned Dafny receipts (`dafny 4.11.0`)

| command | exit | raw result |
| --- | --- | --- |
| `dafny verify tools/formal-verification/verification/aa0530c2c2.reservation-exactness-and-authority-composition.dfy` | 0 | `Dafny program verifier finished with 54 verified, 0 errors` |
| `dafny verify tools/formal-verification/verification/aa0530c2c2c1.correspondence-harness.dfy` | 0 | `Dafny program verifier finished with 1 verified, 0 errors` |
| `dafny audit tools/formal-verification/verification/aa0530c2c2.reservation-exactness-and-authority-composition.dfy` | 0 | `Dafny auditor completed with 0 findings` |
| `dafny audit tools/formal-verification/verification/aa0530c2c2c1.correspondence-harness.dfy` | 0 | `Dafny auditor completed with 0 findings` |

The model was verified DIRECTLY (not merely through the harness), so this is a
new independent model verification: 54/54 baseline reached, 0 errors. No
`assume`, `{:axiom}`, `extern`, `{:verify false}` or weakening was introduced;
the model and harness bytes are UNCHANGED (`FORMAL_MODEL_DELTA=NONE`).

Raw stdout is captured in `w2/verify-model.txt`, `w2/verify-harness.txt`,
`w2/audit-model.txt`, `w2/audit-harness.txt`.

## 2. Inherited 19/19 semantic mutation receipt (digest/identity verified, NOT recalculated)

The predecessor's `w2/semantic-mutants-campaign.txt` — digest verified in W0 as
`606382aacdcdbbccfd11c73887f3124cbe7a8794397a6c86c5e397a4bc385fda` — records
**19 total / 19 KILLED** on the byte-identical frozen model. Because
`FORMAL_MODEL_DELTA=NONE`, the inheritance premise is intact; the campaign was
NOT re-run and no new kill count is claimed.

## 3. Compiled oracle (frozen harness, unaltered)

`dafny run --target:py tools/formal-verification/verification/aa0530c2c2c1.correspondence-harness.dfy`
→ exit 0, `1 verified, 0 errors`, **28 rows**. The harness was NOT edited to
match observations. Rows are in `w2/oracle-rows.txt`.

## 4. Successor comparator (ADDITIVE; predecessor preserved byte-identically)

`tools/formal-verification/verification/aa0530c2c2c1c1.comparator.py` reuses the
predecessor's strict per-key validation and changes exactly:

* the nine D4/D5/D6 keys move from MODEL_ONLY into the DIRECT roster, each with
  its own ONE measured field (`value`);
* the two remaining keys stay MODEL_ONLY with their reasons
  (`D1_MISSING_PREREQUISITE_GUIDANCE`, `D6_AUTHORIZED_PUBLICATION_ABSTRACT`);
* inherited-17 and fresh-9 counts are reported SEPARATELY.

Run (exit 0) — raw output in `w2/comparator-output.txt`:

```
DIRECT_CASES 26            INHERITED_CASES 17    INHERITED_MATCHED 17
INHERITED_MATCHED_FIELDS 17/17                    FRESH_CASES 9
FRESH_MATCHED 9            FRESH_MATCHED_FIELDS 9/9
MATCHED_CASES 26           MATCHED_FIELDS 26/26   MODEL_ONLY_DECLARED 2
BASELINE_MATCH True
NEGATIVE_CONTROLS 18 ALL_REJECTED True
```

Inherited 17 rows are the predecessor's, reproduced verbatim in
`w2/observed-combined-rows.txt` (source: predecessor `w1/observed-rows.txt`,
digest verified in W0) and are labelled inherited, NOT freshly executed.

## 5. Targeted sensitivity controls (all rejected, baseline restored PASS)

`F01` missing fresh key · `F02` extra observed key · `F03` duplicate fresh key ·
`F04` wrong fresh field name · `F05` wrong bool type · `F06` extra inapplicable
field on a fresh key · `F07` missing inherited key · `F08`–`F11` D4
lawful/stale/foreign/malformed eligibility flipped · `F12`–`F14` D5
existence-only/attestation-only/eligible settlement flipped · `F15`–`F16` D6
observation-capability / unsupported-containment outcome flipped · `F17`–`F18`
MODEL_ONLY keys promoted into observed.

Baseline PASS → each control FAIL at the intended key/field → baseline PASS.
The 22 predecessor controls remain inherited for the unchanged obligations.
