# ACT-CLINEMM-AA-05-30-C2-C2-C1-C1-FINAL-D4-D5-D6-EXECUTABLE-AND-GATE-RECEIPT-CLOSURE-01

## Disposition

**D1 (source) — AA05_30_FINAL_D4_D5_D6_SOURCE_QUALIFICATION_CLOSED.**
**Host settlement: BLOCKED on the two host-verified children** (bun-dependent
executable gates unavailable in this environment), reported separately and
plainly.

## Scoreboard

| item | value |
| --- | --- |
| D4 keys freshly observed | 4 / 4 (`LAWFUL=true`, `STALE=false`, `FOREIGN=false`, `MALFORMED=false`) |
| D5 keys freshly observed | 3 / 3 (`EXISTENCE_ONLY=false`, `ATTESTATION_ONLY=false`, `ELIGIBLE=true`) |
| D6 keys freshly observed | 2 / 2 (`OBSERVATION_GRANT_IS_NOT_WRITER=false`, `UNSUPPORTED_CONTAINMENT_WITHHOLDS=false`) |
| inherited matched keys | 17 (12 production-derived + 5 derived geometry; **historical, not newly executed here**) |
| fresh matched keys | 9 |
| model-only keys | 2 (`D1_MISSING_PREREQUISITE_GUIDANCE`, `D6_AUTHORIZED_PUBLICATION_ABSTRACT`) |
| oracle rows | 28 |
| compared keys | 26 (17 inherited + 9 fresh, separately labelled) |
| matched fields | 26 / 26 |
| model `dafny verify` (4.11.0) | **54 verified, 0 errors** |
| harness `dafny verify` (4.11.0) | **1 verified, 0 errors** |
| model `dafny audit` | **0 findings** |
| harness `dafny audit` | **0 findings** |
| semantic mutants | **19 / 19 KILLED** — INHERITED on the byte-identical model (digest verified, not recalculated) |
| comparator controls | **18 / 18 rejected**, baseline PASS restored |
| focused witness | **9 passed / 9** |
| `repository-hygiene` | **NOT RUN** — host-verified child, bun unavailable |
| `extension-typecheck` | **NOT RUN** — host-verified child, bun unavailable |
| `PRODUCTION_DELTA` | **NONE** |
| `FORMAL_MODEL_DELTA` | **NONE** |

Committed subject identity is bound by the final commit; the seal manifest
`SHA256SUMS` is verified on committed bytes.

## Residual labels

```
AA0529_PUBLICATION=OPEN/PARKED
MODEL_SELECTION=NOT_EXECUTED
LIVE=NOT_OBSERVED
ARTIFACT=UNBOUND
NATIVE_ENFORCEMENT=NOT_EXECUTED
UX_IMPROVEMENT=UNMEASURED
```

No claim of live model compliance, native enforcement or TOCTOU.

## Exact remaining items and smallest prerequisite

1. `repository-hygiene` and `extension-typecheck` are host-verification
   obligations. They could not be executed because `bun` is not on PATH in this
   execution environment; the canonical drivers require it. Smallest
   prerequisite: operator-authorized host verification on the committed subject
   (or a bun runtime in the execution environment).
2. No engineering repair is proposed. The D4 `command-job:` runtime-observation
   reference kind could not be exercised because `CommandJobManager` cannot
   spawn in this sandbox (the unchanged incumbent matrix rows 1 and 10 fail
   identically); the same predicate was exercised through the file-reference
   kind of the same resolver. This is recorded as a bounded limitation, not
   laundered as a pass.

## Not done (by design)

No automatic successor, no new RED/ablation/mutation/geometry/guidance/
lifecycle/sandbox campaign, no production repair, no model change, no corpus
change, no publisher activation, no VSIX/package/install, no dogfood or full
integrated gate campaign.
