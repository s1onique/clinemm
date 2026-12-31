# ACT-CLINEMM-TDI-01-C1 — W4 frozen keyed correspondence roster

Executed correspondence between the **compiled verified Dafny model** and the
**real production seams**. Reuses the incumbent TDI-01 harness, producer and
comparator; nothing duplicated, no second TDI authority.

## Inputs (exact digests at the comparison)

| role | file | sha256 |
| --- | --- | --- |
| verified model (F01-F06) | `tdi01.toolchain-dependency-injection.dfy` | `bb044c43326a0ae04030c25ced8572f84154b991b0af380d908d1f77551bab8c` |
| oracle harness (compiled) | `tdi01.correspondence-harness.dfy` | `947bbd267a1c9de9776863818fba48df0d829451fa81ba09e9ad141482637c61` |
| production producer | `tdi01.observed-rows.produce.ts` | `3617e5d78f3f534a9d88bf2b6c64c7170ed0793bf5a78de0ce5d651101281473` |
| comparator | `tdi01.correspondence-check.ts` | `a0e73a2338f9b165d720a4cb863cd195950d84f889a2d71fc4ce13e3c3b91c16` |
| oracle rows (executed) | `/tmp/tdi01c1-oracle-rows.txt` | `fac490d566c8614568da868127ca21d63886449b141284dc607c1b0207c70420` |
| observed rows (executed) | `/tmp/tdi01c1-observed-rows.txt` | `ff604e00106478bf9a9e33d4051bf2f3e49d7a500bf28486a43a0515aa40c14f` |

Oracle produced by the **compiled verified model** (`dafny build --target:js`,
run under `/opt/homebrew/bin/node`). Observed produced by driving the **real**
`createHostToolchainBindingProvider` and the **real** `materializeEnvironment`
over an ephemeral filesystem fixture. No hand-ported oracle substitutes for the
compiled model.

## Result

```
BASELINE ok=true matchedCorrespondence=14 modelOnly=22
RESULT baseline=PASS matchedCorrespondence=14 controlsPassed=16/16
```

- required production-observable keys: **14**, all present on both sides, all
  fields exactly equal;
- extra observed keys: **0**; duplicate keys: **0**; malformed rows: **0**;
- model-only oracle rows: **22** (declared `origin=model_only`, never counted
  as production matched).

## Compared key roster (production-observable)

| key | compared fields | evidence class |
| --- | --- | --- |
| `RES-UNIQUE` | resolution | production_observed |
| `RES-MISSING` | resolution | production_observed |
| `RES-AMBIGUOUS` | resolution | production_observed |
| `RES-FOREIGN-DIR-DOES-NOT-RESOLVE` | resolution | production_observed |
| `ENV-PROJECTION-WINS` | pathIsProjection | production_observed |
| `ENV-NO-AMBIENT-SECRET` | leaked | production_observed |
| `ENV-LEGACY-AMBIENT-PATH` | pathIsAmbient | production_observed |
| `C01-CONFIGURED-RESOLVED` | compose | production_observed |
| `C01-CONFIGURED-UNAVAILABLE` | compose | production_observed |
| `C02-PINNED-MATCH` | resolution | production_observed |
| `C02-WRONG-IDENTITY` | resolution | production_observed |
| `C02-EMPTY-INVENTORY` | resolution | production_observed |
| `C02-EMPTY-PROJECTION` | resolution | production_observed |
| `C02-UNPINNED-LEGACY` | resolution | production_observed |

## Model-only oracle rows (22, distinct evidence class)

Predecessor model-only rows (17) plus successor C01/C02/C04/C05/C06 rows that
observe pure-model decisions not reachable at a production boundary
(`C01-ABSENT-SELECTION`, `C02-EMPTY-PROJECTION`-adjacent model reasoning,
`C04-*` readiness, `C05-*` parity, `C06-UNAVAILABLE-ALWAYS-KNOWN`). These are
pure-model decisions and are **never** counted as production matched.

## Explicit supersession

`RES-EMPTY-REQUIREMENTS` (predecessor row recording "empty required inventory
resolves" — the P0.2/R02 defect) is **retired** and replaced by
`C02-EMPTY-INVENTORY`. The comparator enforces this explicitly: a run in which
the retired key is still observed, or its successor is absent, fails.

## Mandatory comparator negatives — all rejected (16/16)

Structural: `missing-observed-row`, `missing-oracle-row`, `extra-observed-row`,
`duplicate-observed-row`, `malformed-row`, `duplicate-field`.
Behavioural: `ambient-fallback-accepted`, `shadow-accepted`,
`projection-ignored`, `ambient-secret-leaked`, `legacy-mode-lost`,
`stale-success-accepted`.
Provenance: `model-row-claims-production`, `observed-row-claims-model`.
Supersession: `superseded-key-resurrected`, `superseded-replacement-dropped`.

## Toolchain honesty

The compiled JS harness ran under `/opt/homebrew/bin/node` (v26.0.0). Running it
with the ambient PATH failed with `Unable to start node.js (node)` — the live
RCT-01 condition. No version was substituted silently; the concrete observed
identity is recorded above.
