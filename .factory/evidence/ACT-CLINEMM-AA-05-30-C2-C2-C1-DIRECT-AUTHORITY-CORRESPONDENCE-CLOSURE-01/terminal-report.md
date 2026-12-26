# ACT-CLINEMM-AA-05-30-C2-C2-C1 — DIRECT AUTHORITY CORRESPONDENCE CLOSURE

## Disposition

**D2 — AA05_30_C2_C2_C1_QUALIFICATION_PARTIAL_EXACT_REOPEN_REQUIRED**

The Q1/Q3a structural qualification defects ARE corrected and executed on frozen
production (per-key schema, 17/17 measured fields, fresh Dafny verify/audit,
19/19 semantic mutants, 22/22 comparator controls rejected). D1 is NOT claimed,
because two required qualifications are not established in this environment:

1. **D4 (references) and D5 (settlement) and D6 (publication) families were not
   re-observed at fresh seams** in this ACT — they remain declared MODEL_ONLY
   with concrete reasons. Their incumbent witnesses are unchanged and exist, but
   this ACT did not execute them, so it reports the limitation rather than
   closure.
2. **The two host-required executable gates (`repository-hygiene`,
   `extension-typecheck`) could not be executed**: `bun` is not on PATH here and
   the canonical drivers require it. No gate result is claimed.

## Scoreboard

| item | status |
| --- | --- |
| R1/R2 inherited production repair | unchanged; `PRODUCTION_DELTA=NONE` |
| Q1 (placeholder fields counted as measured) | **corrected** — per-key schema, 17/17 real fields |
| Q2 (guidance/approval/reference/settlement/publication MODEL_ONLY) | **partially corrected** — D1/D2/D3/D7 now DIRECT (17 keys); D4/D5/D6 still MODEL_ONLY |
| Q3a (global enum, inapplicable stage) | **corrected** — a geometry key has no stage field; control Q10 rejected |
| E (fresh raw receipts) | **corrected for the formal layer** — raw verify/audit/oracle/comparator/mutants captured; gate receipts unavailable |

### Direct observation D1–D7 and field provenance

| family | direct? | keys |
| --- | --- | --- |
| D1 guidance | **DIRECT** | `D1_GUIDANCE_CORRECT`, `D1_RETIRED_PREFERENCE_ABSENT` (real inspect notice text) |
| D2 editor stage/authority | **DIRECT** | `D2_RESERVED_STORE_VERDICT`, `D2_LAWFUL_IN_REPO_VERDICT`, `D2_MIXED_WHOLE_REFUSAL_VERDICT`, `D2_RESERVED_STAGE`, `D2_UNSAT_APPROVAL_STAGE` |
| D3 lifecycle | **DIRECT** | `D3_RESERVATION_CONSERVED_AFTER_REVOKE` (live grant revoked, namespace persists) |
| D4 references | **MODEL_ONLY** | 4 keys (`D4_*`) |
| D5 settlement | **MODEL_ONLY** | 3 keys (`D5_*`) |
| D6 publication | **MODEL_ONLY** | 3 keys (`D6_*`) |
| D7 reservation/profile | **DIRECT** | `D7_NS_WITHHELD_EQUAL`, `D7_NS_WITHHELD_DISJOINT_WS`, `D7_EMITTED_DENY_AUTHORITATIVE`, `D7_ORDINARY_LAWFUL_ROUTE` + 5 derived geometry keys |

### Model / harness identity and mutation counts

| artifact | SHA-256 / result |
| --- | --- |
| frozen C2-C2 model | `a358d969237281969f16336ed003605c2f877c94e271146220f891bd2864a2a0` (unchanged) |
| successor harness | `aa0530c2c2c1.correspondence-harness.dfy` |
| successor comparator | `aa0530c2c2c1.comparator.py` |
| `dafny verify` (4.11.0) | **1 verified, 0 errors** |
| `dafny audit` (4.11.0) | **0 findings** |
| semantic mutants | **19 total / 19 KILLED**, baseline restored |
| oracle rows | 28 (17 DIRECT + 11 MODEL_ONLY) |
| comparator | `DIRECT_CASES 17`, `MATCHED_CASES 17`, `MATCHED_FIELDS 17/17`, `MODEL_ONLY_DECLARED 11`, `BASELINE_MATCH True`, `NEGATIVE_CONTROLS 22 ALL_REJECTED True` |

### Gate / manifest identity and host settlement

| item | state |
| --- | --- |
| predecessor 10-entry SHA256SUMS | **10/10 verified** |
| focused witness | **5 passed / 0 failed** |
| `repository-hygiene` | **NOT RUN** (bun unavailable) — host-required |
| `extension-typecheck` | **NOT RUN** (bun unavailable) — host-required |
| host ledger settlement | **BLOCKED** — the two host-verified child items remain outstanding |

### Residual labels

```
AA0529_PUBLICATION=OPEN/PARKED
MODEL_SELECTION=NOT_EXECUTED
LIVE=NOT_OBSERVED
ARTIFACT=UNBOUND
NATIVE_ENFORCEMENT=NOT_EXECUTED
UX_IMPROVEMENT=UNMEASURED
```

## Exact open discriminators and smallest prerequisite

1. **D4/D5/D6 direct observation** — re-observe the reference-admission,
   settlement-admissibility and publication-park families at their incumbent
   seams (the incumbent witnesses exist and are unchanged); no production change
   is required.
2. **`repository-hygiene` + `extension-typecheck`** — provide the `bun` runtime
   in the execution environment (or an operator-authorized host verification on
   the committed subject).

No production repair is proposed. No new state machine, authority, publication
route, policy redesign or corpus change was introduced.
