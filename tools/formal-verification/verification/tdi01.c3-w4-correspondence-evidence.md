# ACT-CLINEMM-TDI-01-C3 — W4 strict compiled executable correspondence (K01–K05)

Status: EXECUTED on the C3 subject (oracle compiled from the verified model, production
rows driven through the real modules, comparator exit 0).

## What was compared

| Stage | Command | Result |
| --- | --- | --- |
| Model verify (C3 layer) | `dafny verify tdi01.toolchain-dependency-injection.dfy` | **107 verified, 0 errors** |
| Harness compile (JS) | `dafny build --target:js tdi01.correspondence-harness.dfy -o /tmp/tdi01-oracle-c3` (PATH incl. node) | 3 verified, 0 errors |
| Oracle execute | `NODE_PATH=tools/formal-verification/node_modules /opt/homebrew/bin/node /tmp/tdi01-oracle-c3.js` | exit 0, **66** `TDI01_ROW\|` rows |
| Production rows | `bun tdi01.observed-rows.produce.ts /tmp/tdi01-observed-c3.txt` | exit 0, **40** `TDI01_OBS\|` rows |
| Comparator | `bun tdi01.correspondence-check.ts /tmp/tdi01-oracle-c3.txt /tmp/tdi01-observed-c3.txt` | **exit 0** |

Comparator output (verbatim head/tail):

```
BASELINE ok=true matchedCorrespondence=40 modelOnly=26
RESULT baseline=PASS matchedCorrespondence=40 controlsPassed=24/24
```

## Denominators (strict bijection)

| Class | Count |
| --- | --- |
| Required observed keys (`REQUIRED_OBSERVED_KEYS`) | 40 |
| Matched (key + identical field shape + identical values) | **40** |
| Missing | 0 |
| Extra | 0 |
| Duplicate | 0 |
| Mismatch | 0 |
| Malformed | 0 |
| Model-only oracle rows (never credited as production) | 26 |
| Comparator negative controls detected | 24 / 24 |

Inherited C1 roster preserved: the historical 20 matched keys are still required and
still match (RES-*, ENV-*, C01-*, C02-*, C03-*); the C1 `C02-UNPINNED-LEGACY`
predecessor key is **retired with a declared replacement** `K02-UNPINNED-REFUSED`
(SUPERSEDED_OBSERVED_KEYS), never dropped silently.

## C2 supersession consequence (why the predecessor rows were stale)

The C2 repair made a configured requirement pin BOTH `expectedVersion` AND the exact
executable content identity (`expectedIdentity`, SHA-256 of the executable bytes) and
refused an unpinned requirement (`tool_requirement_unpinned`). The producer fixtures
now pin the REAL digest of the REAL fixture shim
(`createHash("sha256").update(readFileSync(nodePath)).digest("hex")`), and the
model gained the matching pinned layer (`TdiResolveC3`, `TdiReqC3`).

## K01–K05 roster (key → typed decision; every key individually asserted)

| Key | Expected (compiled oracle) | Observed (real production) |
| --- | --- | --- |
| K01-CONFIGURED-ORIGIN-RESOLVED | compose=RESOLVED | compose=RESOLVED |
| K01-UNCONFIGURED-LEGACY | compose=UNAVAILABLE:not_configured | compose=UNAVAILABLE:not_configured |
| K01-INVALID-FAILCLOSED | compose=UNAVAILABLE:toolchain_required_inventory_empty | compose=UNAVAILABLE:toolchain_required_inventory_empty |
| K01-INVALID-DISTINCT | distinct=true | distinct=true |
| K01-REVISION-CHANGES | changed=true | changed=true |
| K02-EXACT-IDENTITY-MATCH | resolution=RESOLVED | resolution=RESOLVED |
| K02-OMITTED-VERSION | resolution=UNAVAILABLE:tool_requirement_unpinned | resolution=UNAVAILABLE:tool_requirement_unpinned |
| K02-OMITTED-IDENTITY | resolution=UNAVAILABLE:tool_requirement_unpinned | resolution=UNAVAILABLE:tool_requirement_unpinned |
| K02-UNPINNED-REFUSED | resolution=UNAVAILABLE:tool_requirement_unpinned | resolution=UNAVAILABLE:tool_requirement_unpinned |
| K02-WRONG-VERSION | resolution=UNAVAILABLE:tool_identity_mismatch | resolution=UNAVAILABLE:tool_identity_mismatch |
| K02-SAME-VERSION-WRONG-BYTES | resolution=UNAVAILABLE:tool_content_mismatch | resolution=UNAVAILABLE:tool_content_mismatch |
| K02-AMBIGUOUS | resolution=UNAVAILABLE:tool_ambiguous | resolution=UNAVAILABLE:tool_ambiguous |
| K02-MISSING | resolution=UNAVAILABLE:tool_missing | resolution=UNAVAILABLE:tool_missing |
| K03-RETARGET-INVALIDATES | reusable=false | reusable=false |
| K03-SAME-PATH-REPLACEMENT-INVALIDATES | reusable=false | reusable=false |
| K04-SAME-BINDING-ACCEPTED | receipt=ACCEPTED | receipt=ACCEPTED |
| K04-DIFFERENT-BINDING-REJECTED | receipt=REJECTED | receipt=REJECTED |
| K04-OLD-REVISION-REJECTED | receipt=REJECTED | receipt=REJECTED |
| K04-DIFFERENT-IDENTITY-REJECTED | receipt=REJECTED | receipt=REJECTED |
| K05-DIRECT-CONFIGURED-LOOKUP | resolution=RESOLVED | resolution=RESOLVED |
| K05-CONFIGURED-UNAVAILABLE-NO-FALLBACK | resolution=UNAVAILABLE:tool_missing | resolution=UNAVAILABLE:tool_missing |

### What each production row really drives

- **K01** — `resolveTrustedToolchainConfiguration(selector)` on REAL configuration files
  written to the fixture root: a valid pinned configuration, an absent selector, a
  malformed configuration (`required` missing). Invalid is fail-closed and distinct from
  the intentional unconfigured legacy lane. Revision identity observed through
  `resolveTrustedToolchainConfigurationRevision` for two declared revisions.
- **K02** — `createHostToolchainBindingProvider` over the real admitted directory with
  the real pinned digest: exact match, omitted version, omitted identity, unpinned,
  wrong version (content matches, observed version differs), same version/wrong bytes
  (`admitted-b` shim carries a different canonical digest), ambiguous (two admitted
  directories), missing (the `empty` admitted directory).
- **K03** — real filesystem mutation between two `resolve()` calls on the SAME provider
  instance: symlink retarget keeping the old referent intact, and same-path byte
  replacement. The C2 freshness revalidation refuses both (`reusable=false`).
- **K04** — `createHostExecutionEnvironmentProvider` (configured) mints the opaque
  binding; the real `createHostToolchainReadinessObservationProvider` records one host
  observation in that binding under `cfg:r1`; the real consumer
  `deriveContextBoundToolchainReadiness` is asked for the readiness decision in the
  matching binding (ACCEPTED) and in three adversarial contexts (different binding,
  older revision, different tool identity) — all REJECTED.
- **K05** — the configured selection from the real origin resolves the direct lookup;
  a configured selection whose projection cannot supply the pinned tool reports
  `UNAVAILABLE:tool_missing` (no ambient fallback: the ambient PATH intentionally does
  not resolve it).

## Comparator negative controls (24 / 24 detected)

Inherited C1 controls (16): missing observed row, missing oracle row, extra observed
row, duplicate observed row, malformed row, ambient-fallback accepted, shadow accepted,
projection ignored, ambient secret leaked, legacy mode lost, model row claiming
production, observed row claiming model, duplicate field, stale success accepted,
superseded key resurrected, superseded replacement dropped.

New C3 controls (8):

| Control | Detected as |
| --- | --- |
| c3-altered-value-wrong-bytes-resolved | `mismatch: K02-SAME-VERSION-WRONG-BYTES.resolution` |
| c3-missing-observed-key | `missing-observed: K03-RETARGET-INVALIDATES` |
| c3-extra-observed-key | `extra-observed: K06-INVENTED-KEY` |
| c3-duplicate-observed-key | `duplicate-observed: K04-SAME-BINDING-ACCEPTED` |
| c3-different-binding-accepted | `mismatch: K04-DIFFERENT-BINDING-REJECTED.receipt` |
| c3-stale-receipt-accepted | `mismatch: K04-OLD-REVISION-REJECTED.receipt` |
| c3-superseded-unpinned-legacy-resurrected | `superseded-still-observed: C02-UNPINNED-LEGACY` |
| c3-superseded-replacement-dropped | `superseded-replacement-missing: K02-UNPINNED-REFUSED` |

## Digests (sha256)

| Artifact | sha256 |
| --- | --- |
| tdi01.toolchain-dependency-injection.dfy | 7dd86c245d3a7f4e0bdd43abbac9f72fedf39c25de40d961d3c2406601042706 |
| tdi01.correspondence-harness.dfy | cbb17ab5a632e09d458e6a96a46bb067822b54e8450a475744ecc13a3e4041fe |
| tdi01.observed-rows.produce.ts | 5d2d436975bd154baf84da04cf8ef6bfd3db002e332b1db24d1a1acb53cfc939 |
| tdi01.correspondence-check.ts | 2cc3d123c8ec7397b3ebc356fee13cc209c6736c547d2a4b02a8d15f7eec0e44 |
| compiled oracle JS | 1feb9fdf96a007cf3f087d7fb3bc6a1936d80b05b674a45b16a4b3c426dfe3dd |
| oracle rows text (66 rows) | 99e2a9fbe7b459718fe8a0c5cbd9b213d549b9f50f109e04c730451ec20d160f |
| observed rows text (40 rows) | 925a56f9144d3a2bfb4a41bdd8cc2b0c448c156345f4cebd363e145b73c1843e |
| comparator output | 5c35319a9a2b61b8e6f0a0fa36021ee90713af8e6b9fa0c0b776f06874f76e0f |

## Declared toolchain (observed, not substituted)

- `dafny` 4.11.0, `z3` 4.16.0 — the pins.
- Node used for the compiled harness: `/opt/homebrew/bin/node` **v26.0.0** — the HOST
  node, NOT the `nodejs_22` pin of the formal flake (the pinned nix devShell is
  unavailable: `nix develop` fails writing `~/.cache/nix/fetcher-cache-v4.sqlite`,
  a read-only cache). The oracle rows therefore come from a non-pinned Node runtime;
  recorded as a declared limitation of the W4 execution.
- Bun: `$HOME/.bun/bin/bun` (repo declares 1.4.2).

## Abstraction limits

- The model's `content`/`version` maps are EXPLICIT OBSERVED FACTS; the model computes
  no digest and runs no probe. The correspondence compares DECISIONS, not proof of
  filesystem race-freedom or permission semantics.
- `K04-*` compares the receipt DECISION (ACCEPTED = the consumer derives
  KNOWN_AVAILABLE) over the real provider/consumer seam; it is not an OS launch or a
  live inference.
- No production match is credited from a proof-only row: the 26 model-only oracle rows
  are counted separately and never as correspondence.
