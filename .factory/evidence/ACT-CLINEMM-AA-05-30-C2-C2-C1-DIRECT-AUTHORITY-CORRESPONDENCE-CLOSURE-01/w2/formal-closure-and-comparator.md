# W2 — FORMAL CLOSURE, ORACLE, COMPARATOR AND CONTROLS

## 1. Additive successor artifacts (FORMAL_MODEL_DELTA=NONE)

The C2-C2 model is preserved byte-identically (verified `a358d96923...` before and
after). No model refinement was needed: the four existing relations
(`EditVerdict`, `ComposeStage`, `Withheld`/`FinalWriteAllowed`,
`ConfersOverNamespace`) already express every DIRECT relation.

| artifact | role |
| --- | --- |
| `tools/formal-verification/verification/aa0530c2c2c1.correspondence-harness.dfy` | additive harness; includes the frozen model, emits per-key rows |
| `tools/formal-verification/verification/aa0530c2c2c1.comparator.py` | strict per-key-schema comparator |

## 2. Dafny (4.11.0) — fresh, raw

| command | result | raw file |
| --- | --- | --- |
| `dafny verify aa0530c2c2c1.correspondence-harness.dfy` | **1 verified, 0 errors** (exit 0) | `w2/verify-harness.txt` |
| `dafny audit aa0530c2c2c1.correspondence-harness.dfy` | **0 findings** | `w2/audit-harness.txt` |

No axioms, `assume`, `extern`, `verify false` or precondition weakening were added.

## 3. Compiled executable oracle

`dafny run --target:py tools/formal-verification/verification/aa0530c2c2c1.correspondence-harness.dfy`
produced **28 rows** (`w2/oracle-rows.txt`): 17 DIRECT + 11 MODEL_ONLY.
Expected values come ONLY from the verified functions applied to frozen fixture
inputs; no observed value enters the harness.

## 4. Strict correspondence — comparator output

`w2/comparator-output.txt`:

```
DIRECT_CASES 17
MATCHED_CASES 17
MATCHED_FIELDS 17/17
MODEL_ONLY_DECLARED 11
BASELINE_MATCH True
NEGATIVE_CONTROLS 22 ALL_REJECTED True
```

Negative controls ALL rejected, including the two defects this ACT targets:

| control | what it proves |
| --- | --- |
| Q06 unknown per-key field | per-key schema enforced |
| Q07 / Q08 invalid enum both sides | enum domain validated |
| Q09 wrong bool type | typing enforced |
| **Q10 geometry key claims DispatchStage** | **Q3a corrected: a geometry key has no stage field** |
| **Q11 missing per-key field** | **per-key field completeness** |
| **Q12 unobserved constant as measured** | **no placeholder/constant can count as a measurement (Q1)** |
| Q13 wrong phase (reserved stage -> DispatchStage) | phase provenance |
| Q14 observation grant relabelled as writer | lifecycle/provenance |
| Q15 scope admission substituted for dispatch | admission != dispatch |
| Q16/Q17 guidance dimensions flipped | D1 family |
| Q18 reference eligibility flipped | D2 family |
| Q19 settlement state flipped | D2 family |
| Q20 protection condition flipped | D7 emitted deny |
| Q21 effective grant condition flipped | D7 reservation |
| Q22 MODEL_ONLY promotion | no model-only promotion |

## 5. Mandatory semantic mutation receipt

`python3 tools/formal-verification/verification/aa0530c2c2.mutants.py`
(reused unchanged on the byte-identical frozen model) — `w2/semantic-mutants-campaign.txt`:

- `BASELINE_SHA256 a358d969237281969f16336ed003605c2f877c94e271146220f891bd2864a2a0`
- **MUTANTS_TOTAL 19  KILLED 19** (every rejection an actual verification error at
  the intended obligation; no parse/resolution error, timeout or crash counted)
- `BASELINE_RESTORED True digest=a358d96923...`

Preserved historical count: 19/19, unchanged.

## 6. Coverage receipt (measured vs declared)

| class | count |
| --- | --- |
| DIRECT keys with a directly measured production field | 12 |
| DIRECT keys that are derived geometry classifications | 5 |
| measured production fields compared | 12 |
| derived geometric classifications compared | 5 |
| MODEL_ONLY keys declared (excluded from observed, not counted as measured) | 11 |
