# AA-05-34-C2 — W0 admission (frozen 108-row corpus custody)

ACT: `ACT-CLINEMM-AA-05-34-C2-READINESS-DELIVERY-AND-EXECUTABLE-EFFECTIVENESS-CLOSURE-01`
Date: 2026-12-27

## Subject

| Fact | Value |
| --- | --- |
| Authorized checkout | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm` |
| Branch | `main` |
| ENTRY HEAD | `02536d2e918d87528f8436311c8e8ddf5dc35e60` |
| ENTRY tree | `39008e3e74c0759f7bad14f008eb6204ae60bc65` |
| Tracked status at admission | clean (`git status --short` empty) |
| C1 source subject (matches ENTRY) | `02536d2e918d87528f8436311c8e8ddf5dc35e60` / tree `39008e3e74c0759f7bad14f008eb6204ae60bc65` |

HEAD is exactly the accepted C1 subject named in the ACT. No drift, no rebinding
required.

## Companion corpus admission

Received companion (operator-supplied, in the admitted workspace):

`~/Downloads/AA-05-34-frozen-workload-ledger-108.json`

Custody copy stored byte-for-byte (exclusive create, `cp -n`) at:

`w0/frozen-AA05-34-workload-ledger-108.json`

| Check | Expected | Observed | Verdict |
| --- | --- | --- | --- |
| SHA-256 | `bfe3fb9929478514a4e54635ed19d6373d0b4250518e4da55214521a6d477fad` | same | **MATCH** |
| Byte size | 196249 | 196249 | **MATCH** |
| Row count (`occurrences`) | 108 | 108 | **MATCH** |
| Unique row keys | 108 | 108 | **MATCH** |
| `Y01`..`Y05` occurrences | each exactly 1 | each exactly 1 | **MATCH** |
| `per_cohort.Y` | 5 | 5 | **MATCH** |
| `per_cohort` sum | 108 | 108 | **MATCH** |

Frozen 103-row prefix ledger present in the authorized checkout:

`.factory/evidence/ACT-CLINEMM-AA-05-33-MPS02-CUSTODY-PREREQUISITE-AND-TEST-EXECUTION-FIVE-OCCURRENCE-CORPUS-01/w0/workload-ledger.json`

| Check | Expected | Observed | Verdict |
| --- | --- | --- | --- |
| SHA-256 | `ab9b04c2fc7496bf7b35df8c9c5d2455e675a20cafe594cb00b84a696437347d` | same | **MATCH** |
| Row count | 103 | 103 | **MATCH** |
| Semantic + field-order diff vs first 103 rows of the 108-row corpus | 0 | 0 | **MATCH** |

`CORPUS_DELTA = NONE`, denominator = **108**. No append builder was run, no
successor ledger was created, the copy was never reserialised/normalised, and
no row was reclassified. Custody import only.

Validation is reproducible:

```
bun .factory/evidence/ACT-CLINEMM-AA-05-34-C2-READINESS-DELIVERY-AND-EXECUTABLE-EFFECTIVENESS-CLOSURE-01/w0/validate-corpus-108.mjs
```

Observed result: `"admitted": true`, `"mismatches": []`, exit 0.
