# W1 — QD3 omitted-family witness and first complete C8 dispatch

ACT: ACT-CLINEMM-OPD-02-C8-COMPLETE-TRUSTED-POLICY-CTX-AND-NATIVE-CURRENT-CLOSURE-01
Item: c8-w1-full-dispatch

## 1. Executed RED — the frozen C7 dispatcher omits two mandatory families

Subject: HEAD `df5c2501b435a5defcb01db38a6cba1adc2ab47f` / tree
`820c7f26f7cbe4be10c0b263884e2b1274decd54` (clean porcelain).

Command (pinned nix dev shell + resolved NODE_PATH for `bignumber.js`):

```
NODE_PATH=<repo>/tools/formal-verification/node_modules \
XDG_CACHE_HOME=/tmp/c8-clinemm-xdg-cache \
nix develop --offline --no-write-lock-file path:./tools/formal-verification \
  --command /Volumes/UserData/Users/chistyakov/.bun/bin/bun \
    tools/formal-verification/verification/opd02c7.trusted-invocation.ts
```

Actual output:

```
step=dafny-version exit=0 stdout_bytes=7 stdout_sha=14545984ebf1
step=node-version exit=0 stdout_bytes=9 stdout_sha=28d5d468fcfe
step=build-transport-oracle exit=0 stdout_bytes=59 stdout_sha=8ce85ec7ed89
step=run-transport-oracle exit=0 stdout_bytes=2149 stdout_sha=9cd5d3cb654c
transport_oracle_rows=31 parse_failures=0
policy_oracle_rows=56
c7_family name=C7-semantic required=12 executed=12 compared=12 passed=12 mismatches=0
c7_family name=C7-wrapper-publication required=9 executed=9 compared=9 passed=9 mismatches=0
c7_family name=C4-additive+C6-length required=28 executed=28 compared=28 passed=28 mismatches=0
c7_comparator_invocations=1
c7_observed_acquisitions=1
c7_compared_rows=49
c7_FAILURES=0
c7_ALL_PASS=true
c7_verdict=ADMITTED_GREEN
c7_qualifying=true
```

**Falsifier established.** The ONE trusted qualifying invocation parses
`policy_oracle_rows=56` and then compares only `c7_compared_rows=49`
(12 + 9 + 28). No `C1C2-baseline-policy` family and no `C4-strict-readback` family
are registered, yet the invocation reports `ADMITTED_GREEN` with
`c7_qualifying=true`. This is exactly QD3-R1 (the 56-row / 137-field policy
baseline is never consumed by the qualifying invocation — it is compared in a
DIFFERENT `invokeTrustedInvocation()` call inside
`opd02c7.conserved-roster.ts::c7ConservedBaseline()`) and QD3-R2 (the 19 strict
retained readbacks are never dispatched).

## 2. Executed GREEN — the versioned C8 complete dispatch

New additive file: `tools/formal-verification/verification/opd02c8.trusted-invocation.ts`
(schema `opd02c8.trusted-invocation.v1`), committed as
HEAD `62d1c696c4855335f8bd1c865f80fd3c2c24bbb8`.

It imports every frozen predecessor (no frozen byte edited) and, in the SAME
identity-bound invocation, consumes its own admitted policy raw for the full
mandatory inventory. Actual output:

```
transport_oracle_rows=31 parse_failures=0
policy_oracle_rows=56
c7_strict_roster_digest=908d73654975404fdaed892c81724e5b719810d5b46320f37d6c0da35084b7af
c7_strict_frozen_roster_digest=908d73654975404fdaed892c81724e5b719810d5b46320f37d6c0da35084b7af
c7_strict required=19 observed=19 refused=0 substituted=0
C8_BASELINE_TOTAL rows required=56 executed=56 compared=56 passed=56 diag=70/70 detail=25/25 inputKey=42/42 mismatches=0
C8_BASELINE_FIELDS compared=137 passed=137
c8_family name=C1C2-baseline-policy required=56 executed=56 compared=56 passed=56 mismatches=0 refusals=0 substitutions=0
c8_family name=C1C2-baseline-fields required=137 executed=137 compared=137 passed=137 mismatches=0 refusals=0 substitutions=0
c8_family name=C4-strict-readback required=19 executed=19 compared=19 passed=19 mismatches=0 refusals=0 substitutions=0
c8_family name=C7-semantic required=12 executed=12 compared=12 passed=12 mismatches=0 refusals=0 substitutions=0
c8_family name=C7-wrapper-publication required=9 executed=9 compared=9 passed=9 mismatches=0 refusals=0 substitutions=0
c8_family name=C4-additive+C6-length required=28 executed=28 compared=28 passed=28 mismatches=0 refusals=0 substitutions=0
c8_comparator_invocations=1
c8_observed_acquisitions=1
c8_compared_rows=261
c8_compared_fields=137
c8_FAILURES=0
c8_ALL_PASS=true
c8_verdict=ADMITTED_GREEN
c8_qualifying=true
```

## 3. Honest accounting caveat (overlap mapping)

`c8_compared_rows=261` is the SUM of per-family compared counts
(56 + 137 + 19 + 12 + 9 + 28). The 137 `C1C2-baseline-fields` checks are derived
from the SAME 56 policy rows as `C1C2-baseline-policy`, so 261 is **NOT** 261
distinct production observations.

| Family | Rows/fields | Observation boundary |
| --- | --- | --- |
| C1C2-baseline-policy | 56 | compiled C2 policy oracle, THIS invocation |
| C1C2-baseline-fields | 137 | same 56 policy rows (70+25+42) — OVERLAPPING |
| C4-strict-readback | 19 | strict detail observation per required roster row |
| C7-semantic | 12 | transport oracle + model-derived semantic rows |
| C7-wrapper-publication | 9 | wrapper witness |
| C4-additive+C6-length | 28 | frozen C4 additive IDs + C6 length rows |

`c8_compared_fields=137` counts the policy fields only and is not summed into the
row figure.

## 4. Pre-collection refusal discipline (observed, not printed)

A run with an untracked working-tree entry produced:

```
c8_dispatch=REFUSED_PRE_COLLECTION
c8_comparator_invocations=0
c8_observed_acquisitions=0
c8_compared_rows=0
c8_compared_fields=0
C8_REFUSAL DIRTY_CLOSURE_REFUSED
c8_verdict=REFUSED_PRE_COLLECTION
c8_qualifying=false
```

## 5. Environment prerequisites discovered (real, not assumed)

- Must run inside the pinned `nix develop` shell; outside it the steps report
  `TOOLCHAIN_DAFNY`/`TOOLCHAIN_NODE` failures.
- `dafny build --target:js` needs `NODE_PATH` at
  `tools/formal-verification/node_modules` for `bignumber.js`; without it
  `step=build-transport-oracle exit=3` with `Cannot find module 'bignumber.js'`.
- Closure admission fails closed with `DIRTY_CLOSURE_REFUSED` unless porcelain
  is clean.
- Nix needs a writable `XDG_CACHE_HOME`; the default
  `~/.cache/nix/fetcher-cache-v4.sqlite` is read-only here.

## 6. Executed control corpora through the C8 route

All five corpora below were EXECUTED in the pinned dev shell
(`nix develop --offline --no-write-lock-file path:./tools/formal-verification`,
with `NODE_PATH=<repo>/tools/formal-verification/node_modules` and
`XDG_CACHE_HOME=/tmp/c8-clinemm-xdg-cache`), each with an actual exit code and
raw output. They are additive qualification-only control files; no production,
existing formal-model or TWL byte was changed.

### 6.1 C8 commit chain

| Commit | Content |
| --- | --- |
| `62d1c696c4855335f8bd1c865f80fd3c2c24bbb8` | first C8 complete trusted invocation (`opd02c8.trusted-invocation.ts`), 56/137 + 19 + 12 + 9 + 28 GREEN |
| `4b2ec0c0c80e3ae407914165b629b10ce9548361` | `assertCompleteRoster` export + omission control corpus |
| `9fea5be000f4739934be5b614b570940dbaaf56b` | comparator wrong-value controls |
| `9e9d1f5f69c035b77256a39461536d2bdd6899eb` | strict-readback variant controls |
| `675b2a777fefc395438d1e9d4db245e79f155947` | C7 QD2-A/B mapped onto the C8 route |
| `aace2b70b7553bc48bd0d3d690a1df362e2f9163` | six inherited C7 W1b pre-collection refusals mapped to the C8 route |

### 6.2 Omission corpus (W1b / QD3-R1 + QD3-R2 omission)

`opd02c8.trusted-invocation.controls.ts` — 9 arms GREEN. A missing
`C1C2-baseline-policy`, missing `C1C2-baseline-fields`, missing
`C4-strict-readback`, the exact frozen-C7 49-only shape, duplicate,
zero-required, short and unexpected family all trigger named failure tokens from
`assertCompleteRoster`; none leaves `qualify=true`.

### 6.3 Comparator wrong-value corpus

`opd02c8.comparator-controls.ts` — 3 controls GREEN against a confirmed
56-row / 0-mismatch GREEN baseline on the real admitted compiled policy raw
(`policy_raw_bytes=14729`, `policy_raw_sha256=78ef1fe6…`, job
`cmd_myd9v18oukgl6p82`):

- `e9-detail-collapse:W4-16-rt-reconnaissance` — the ACT's E9 discriminator.
  The only `stagnation_reconnaissance` row in the 56 is
  `W4-16-rt-reconnaissance`; collapsing its detail to `stagnation_recovery`
  (both closed detail tags, so the raw still parses 56 rows in exact frozen id
  order) yields exactly 1 mismatch on that row's `detail`, coarse diagnosis
  untouched.
- `wrong-diagnosis-valid-shape` — a valid-shaped wrong diagnosis survives
  parsing and yields 2 mismatches. The comparator labels a diagnosis mismatch
  by the RECEIVER field it is consumed through — `bridge` and `committed` — not
  by the raw column name, consistent with the 70-diagnosis family accounting.
- `wrong-typed-input-identity` — a wrong typed input identity reds exactly the
  `inputKey` field (1 mismatch).

### 6.4 Strict-readback variant corpus (QD3-R2)

`opd02c8.strict-readback-controls.ts` — 10 controls GREEN (job
`cmd_myd9whwx5tva9wxv`). Exercises the REAL consumer predicates exported by the
frozen C4 module (`strictDetailQualifies`, `incumbentDetailQualifies`):

| Variant | Verdict |
| --- | --- |
| baseline bounded read-back | accepted `QUALIFYING_BOUNDED_READBACK` |
| missing | `REFUSED:REQUIRED_READBACK_ABSENT` |
| elided | `REFUSED:REQUIRED_READBACK_ELIDED:<elided>` |
| incomplete stimulus | `REFUSED:REQUIRED_DETAIL_STIMULUS_INCOMPLETE` |
| foreign model-only classifier | `NOT_A_PRODUCTION_OBSERVATION:MODEL_ONLY_CLASSIFIER` |
| foreign classifier projection source | `NON_QUALIFYING_SOURCE` |
| unapplied (empty tag) | `EMPTY_OBSERVED_TAG` |
| incumbent elided substitution | `NON_QUALIFYING_SUBSTITUTED_CLASSIFIER_AFTER_LOST_READBACK` |
| incumbent classifier projection | `NON_QUALIFYING_SUBSTITUTED_CLASSIFIER` |
| incumbent bounded read-back | accepted `QUALIFYING_BOUNDED_READBACK` |

Honest classification: the observation INPUTS are constructed to shapes the
frozen producer can return (named at `opd02c4.strict-correspondence.ts:203-243`);
the PREDICATE is the real production one. Guard-level discriminator, not a
fresh production read-back execution — the 19 real read-backs are executed by
the C8 invocation itself (`c8_family name=C4-strict-readback required=19
executed=19 compared=19 passed=19 refusals=0 substitutions=0`).

### 6.5 C7 QD2-A / QD2-B mapped onto the C8 semantic computation

`opd02c8.qd2-route-controls.ts` — 0 failures (job `cmd_myd9y8t9dlpju103`). The
C8 route's `C7-semantic` family is exactly `c7.c7SemanticGate(parsedTransport)`
(`opd02c8.trusted-invocation.ts:264`, counted at :415), so the control
recomputes that same computation over changed raw bytes:

- baseline `QD2_C8_BASE_GREEN_12_OF_12` semantic=12/12.
- `QD2_C8_A` (`C6T_W415_DETAIL` Recovery→Reconnaissance) `changed_bytes=true`
  semantic=8/12, mismatched = `C7-03-w415-committed-detail-exact`,
  `C7-05-w415-selected-label-exact`, `C7-07-w415-presentation-detail-presence`,
  `C7-12-w415-w416-committed-detail-distinct-additional` — reject CONFINED to
  the detail-dependent rows, `C7-03` among them.
- `QD2_C8_B` (`C6T_P5_MATCH` Caused(OperatorInterruption)→Caused(
  TwlControlPlaneBoundExhausted)) `changed_bytes=true` semantic=11/12,
  mismatched = `C7-09-matched-publication-cause-exact` — reject at exactly one
  row.

Harness correction, honestly disclosed: the first run failed the two
`rejects_at_C7-0x` assertions while both `semantic_reject` assertions passed,
because the real semantic row IDs are PREFIXED and the assertion used exact
membership. Fixed once to a prefix test (`startsWith`) and added a positive
confinement assertion for QD2-A; no product validator weakened.

### 6.6 Inherited C7 W1b six pre-collection refusals

`opd02c8.precollection-controls.ts` — 0 failures (job `cmd_myd9z754yeawt8ue`),
run on a CLEAN closure (evidence dir held aside; otherwise the refusal would come
from dirt, not from the switch). All six switches the C7 W1b corpus exercised are
conserved by the C8 route (`CONTROL_ONLY_ENV` imported at
`opd02c8.trusted-invocation.ts:69`, checked at :491-493):

`OPD02C6_HARNESS_OVERRIDE_ARTIFACT`, `OPD02C6_SKIP_BASELINE`,
`OPD02C7_SKIP_BASELINE`, `OPD02C7_HARNESS_OVERRIDE_ARTIFACT`,
`OPD02C7_ARCHIVE_RECEIPT`, `OPD02C7_REPLAY_STDOUT_ONLY`.

For EACH, the real boundary reported `verdict=REFUSED_PRE_COLLECTION
qualifying=false compare_dispatches=0 observed_acquisitions=0 families=0
compared_rows=0 compared_fields=0` plus a NAMED
`CONTROL_ONLY_ENV_REFUSED:<name>` failure. Physically verified zero consumption.

### 6.7 Parser-level gap controls (out-of-order, malformed, coherent rehash)

`opd02c8.parser-controls.ts` — 7 controls GREEN (job `cmd_myda27atqfn6riv4`).
Exercises the REAL frozen C2 parser (`parseOracleRowsC2`) and admission
(`admitC2`) against `opd02c2.compiled-correspondence.ts`:

| Control | Result |
| --- | --- |
| `baseline_admission_clean` | failures=0 |
| `baseline_parse_56` | rows=56 |
| `A_out_of_order_rows_refused` | ok=false, `ORACLE_IDS_NOT_EXACT_ORDER` |
| `B_malformed_row_refused` | ok=false, `ORACLE_MALFORMED_ROW_LINE:W4-01-controller-cancel…` |
| `C_rehashed_raw_is_parse_valid` | ok=true |
| `C_rehashed_sha_is_coherent_and_distinct` | sha=`a70ac9cd379f70f13fc311885a104727b6102d5fb6d7fe6d000283e3ec92886f` |
| `C_coherent_rehash_cannot_mint_capability` | failures=4, first=`INVOCATION_CAPABILITY_ABSENT` |

Arm A: swapping two frozen ROW lines is refused with the specific reason
`ORACLE_IDS_NOT_EXACT_ORDER` (parser :320) — an out-of-order roster is never
silently re-sorted. Arm B: dropping a tab field from a ROW line is refused with
`ORACLE_MALFORMED_ROW_LINE` (parser :301). Arm C: a detail value was changed to
another member of the closed detail vocabulary so the mutated raw is still
PARSE-VALID, its sha256 recomputed coherently to a distinct value, and a
caller-supplied invocation view presented with the mutated raw, re-derived rows
and the matching recomputed `artifactSha256` — the REAL admission STILL refused
with 4 failures, first `INVOCATION_CAPABILITY_ABSENT`, because the live
capability is a `WeakSet`-minted process-local token (`LIVE_INVOCATIONS`, :749)
that a rehash cannot mint and the digests are recomputed from actual bytes.

### 6.8 Post-collection identity drift refused with zero comparison consumption

`opd02c8.drift-controls.ts` — 9 controls GREEN (job `cmd_myda3o660y8z6abd`),
run on a CLEAN closure (porcelain 0). The completion stage was EXPORTED for
this control (`C8Input` + `c8CompleteInvocation`; `opd02c8.trusted-invocation.ts`
:168-186, behaviour-neutral — `runC8QualifyingInvocation()` remains the only
entrypoint that observes subject/closure/toolchain).

The control drives the REAL admission/collection/comparison stage with a STALE
closure (one bound file's sha256 replaced by a wrong digest):

```
drift_transport_raw_sha=9cd5d3cb654c4d18bf172d556426bacbbd3fef3f79cc33dc9242322d488631e6
PASS closure_complete files=23 absent=0
drift_tampered_path=tools/formal-verification/flake.lock
drift verdict=REFUSED_POST_COLLECTION qualifying=false compare_dispatches=0
     observed_acquisitions=1 families=0 compared_rows=0 compared_fields=0
named failure: POST_COLLECT_CLOSURE_DRIFT:tools/formal-verification/flake.lock:
     0000…0000!=28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8
c8_drift_controls_failures=0 / c8_drift_controls_all_pass=true
```

The guard at `opd02c8.trusted-invocation.ts:283-284` compared the admitted
closure against the LIVE re-observed closure, fired, and refused: the collector
HAD run (`observed_acquisitions=1`, reported truthfully) but comparison
consumption was ZERO (0 dispatches, 0 families, 0 rows, 0 fields).

Honest boundary: this exercises the very same comparison a mid-flight drift
triggers (admitted-vs-live closure), but the drift was presented as a stale
admitted closure rather than injected while a collector was mid-execution. The
POST-COMPARE guard (:439) is the same `closureDrift` call and was NOT separately
driven; the refusal guarantees the code never reaches it.

## 6.9 Qualifying invocation re-confirmed on the current subject

After the export change, `opd02c8.trusted-invocation.ts` was re-run on the
CURRENT subject `6cebc8fd7f177bc293ccf60ecef40046aa75988a` (job
`cmd_myda491q4j8eda1v`, EXIT=0) and reported all six families identical (56/137,
19, 12, 9, 28), `c8_comparator_invocations=1`,
`c8_observed_acquisitions=1`, `c8_compared_rows=261`, `c8_compared_fields=137`,
`c8_FAILURES=0`, `c8_ALL_PASS=true`, `c8_verdict=ADMITTED_GREEN`,
`c8_qualifying=true`. This is a THIRD independent GREEN execution of the
complete pair (after the two disjoint replays at `9e9d1f5f`).

## 7. Disjoint fresh replay of the complete pair

On a clean committed closure (HEAD `9e9d1f5f69c035b77256a39461536d2bdd6899eb`,
evidence dir held aside) `opd02c8.trusted-invocation.ts` was run TWICE
independently:

- Run A (job `cmd_myd9wv56u7pstd1h`) EXIT=0.
- Run B (job `cmd_myd9x8s0wivenbcl`) EXIT=0 — `diff` of every `^c8_` line
  between A and B produced no difference (`DISJOINT_REPLAY_IDENTICAL`).

Both runs, identically:

| family | required | executed | compared | passed | mismatches | refusals | substitutions |
| --- | --- | --- | --- | --- | --- | --- | --- |
| C1C2-baseline-policy | 56 | 56 | 56 | 56 | 0 | 0 | 0 |
| C1C2-baseline-fields | 137 | 137 | 137 | 137 | 0 | 0 | 0 |
| C4-strict-readback | 19 | 19 | 19 | 19 | 0 | 0 | 0 |
| C7-semantic | 12 | 12 | 12 | 12 | 0 | 0 | 0 |
| C7-wrapper-publication | 9 | 9 | 9 | 9 | 0 | 0 | 0 |
| C4-additive+C6-length | 28 | 28 | 28 | 28 | 0 | 0 | 0 |

`c8_comparator_invocations=1`, `c8_observed_acquisitions=1`,
`c8_compared_rows=261`, `c8_compared_fields=137`, `c8_FAILURES=0`,
`c8_ALL_PASS=true`, `c8_verdict=ADMITTED_GREEN`, `c8_qualifying=true`.

**Honest caveat.** `c8_compared_rows=261` is the SUM of the per-family counts and
OVERLAPS — 137 of those rows are the policy field rows and the 56 are the policy
row roster. Report it as overlapping family-check totals, NOT as 261 distinct
production observations. The distinct production observation boundary is
`c8_observed_acquisitions=1`.

## 8. W1 disposition

All five control corpora and both disjoint replays are executed GREEN and
recorded above. The W0/W1/W2/W6 evidence files and the `w2-ctx-composed/`
artifact tree are in-repo (the `/tmp/c8-clinemm-evidence-hold` park was a
closure-cleanliness measure for the closure-bound runs, not a loss — restored).

W1 is NOT yet attested: the final consistency check (evidence committed, all
predicates confirmed) is pending before any attestation.
