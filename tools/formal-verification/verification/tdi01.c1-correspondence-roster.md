# ACT-CLINEMM-TDI-01-C1 — W4 frozen keyed correspondence roster

Executed correspondence between the **compiled verified Dafny model** and the
**real production seams**. Reuses the incumbent TDI-01 harness, producer and
comparator; nothing duplicated, no second TDI authority.

## Inputs (exact digests at the comparison)

| role | file | sha256 |
| --- | --- | --- |
| verified model (F01-F06) | `tdi01.toolchain-dependency-injection.dfy` | `548ebf359de23fecd65c672979e7ae87f6d0baefa81786d9b46fd567ab6414e7` |
| oracle harness (compiled) | `tdi01.correspondence-harness.dfy` | `c7619d05aaf2d852e788b93acaae95a8afc3e733f677038760b7cdd8ddec2205` |
| production producer | `tdi01.observed-rows.produce.ts` | `713164b6cf31f4d23eaa6b09d964a90ff2bcffddda0eb8339ace8b99eda34667` |
| comparator | `tdi01.correspondence-check.ts` | `a00036576d16691cb628e4dd204b98f4759f834ef0ae8d3522b747213ddace6d` |
| oracle rows (executed) | `/tmp/tdi01c1-oracle-rows.txt` | `4fc0f77e9e1910d49c44bf03bf0dca3bbf660ab16fa271146a4f8d8a0181e6c1` |
| observed rows (executed) | `/tmp/tdi01c1-observed-rows.txt` | `b8b519443f133b44e161398f6ffda16c22cbcfcae34681e6dda21202e9be37ee` |

Oracle produced by the **compiled verified model** (`dafny build --target:js`,
run under `/opt/homebrew/bin/node`). Observed produced by driving the **real**
`createHostToolchainBindingProvider` and the **real** `materializeEnvironment`
over an ephemeral filesystem fixture. No hand-ported oracle substitutes for the
compiled model.

## Result

```
BASELINE ok=true matchedCorrespondence=20 modelOnly=25
RESULT baseline=PASS matchedCorrespondence=20 controlsPassed=16/16
```

- required production-observable keys: **20**, all present on both sides, all
  fields exactly equal;
- extra observed keys: **0**; duplicate keys: **0**; malformed rows: **0**;
- model-only oracle rows: **25** (declared `origin=model_only`, never counted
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
| `C03-CANONICAL-ACCEPTED` | projection | production_observed |
| `C03-RELATIVE-REJECTED` | projection | production_observed |
| `C03-EMPTY-ENTRY-REJECTED` | projection | production_observed |
| `C03-SEPARATOR-REJECTED` | projection | production_observed |
| `C03-ALIAS-REJECTED` | projection | production_observed |
| `C03-WRITABLE-REJECTED` | projection | production_observed |

## Model-only oracle rows (25, distinct evidence class)

Predecessor model-only rows plus successor rows observing pure-model decisions
not reachable at a production boundary: `C01-ABSENT-SELECTION` (no-selection
composition), `C04-*` readiness (5), `C05-*` parity (3),
`C05-DESCENDANT-INTERPRETER-RESOLVED` (descendant/interpreter receiving path —
NOT observed; this is the OS_MANAGED_LAUNCH residual),
`C02-WRONG-IDENTITY`/`C02-AMBIGUOUS` (model-only synonyms),
`C06-AUTHORITY-UNCHANGED-RESOLVED`, `C06-AUTHORITY-UNCHANGED-UNAVAILABLE` and
`C06-UNAVAILABLE-ALWAYS-KNOWN`. These are pure-model decisions and are
**never** counted as production matched.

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
