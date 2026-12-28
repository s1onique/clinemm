# MPS-04-C3 I5 — native executable correspondence (accounting projection)

Reuses the incumbent MPS-02 correspondence convention: a `.dfy` harness that
PROVES NOTHING, compiles the VERIFIED model's own functions, and emits produced
rows; a TypeScript comparator independently captures REAL PRODUCTION rows and
requires an exact match.

## Artifacts

| Role | Path |
| --- | --- |
| Oracle harness (verified model executed) | `tools/formal-verification/verification/mps04c3.correspondence-harness.dfy` |
| Comparator + registered roster + negative controls | `tools/formal-verification/verification/mps04c3.correspondence.ts` |
| Model under test | `tools/formal-verification/verification/mps04.skill-exposure-accounting.dfy` |
| Production seam captured | `sdk/packages/core/src/extensions/config/skill-exposure-telemetry.ts` (`SkillExposureAccumulator`) |

## Commands and observed exits (Dafny 4.11.0, `/run/current-system/sw/bin/dafny`)

1. `dafny translate js --include-runtime tools/formal-verification/verification/mps04c3.correspondence-harness.dfy -o tools/formal-verification/.tmp-oracle-mps04c3/mps04oracle`
   → exit 0, `Dafny program verifier finished with 6 verified, 0 errors`
   (translation is a verified, disposable artifact; the `.tmp-oracle-mps04c3`
   directory is NOT committed)
2. `bun tools/formal-verification/.tmp-oracle-mps04c3/mps04oracle.js`
   → exit 0, 13 canonical rows (the oracle executes the model's `Fold` /
   `ApplyOne` over the registered case population)
3. `bun tools/formal-verification/verification/mps04c3.correspondence.ts tools/formal-verification/.tmp-oracle-mps04c3/mps04oracle.js`
   → exit 0, `correspondence: compared=13 mismatches=0`,
   `negative controls: all rejected structurally`, `CORRESPONDENCE OK`

Note on the JS target: the translated oracle imports `bignumber.js`, which is a
declared dependency of `tools/formal-verification/package.json`; running the
oracle from inside that package (the incumbent arrangement) resolves it. The
`js` target was used because the `cpp` target rejects the model's Unicode
comment characters (`Feature not supported for this compilation target:
Unicode chars`).

## Registered case roster (frozen before execution)

`C01 C02 C03 C04 C05 C06 C07 C08 C09 C10 C11 C12 C13`

Row grammar: `case|attempts|selected|distinctLoadedVersions|distinctExposedVersions|uniqueRequestsWithSkillMaterial|discoveryObserved`.

Oracle rows observed:

```
C01|0|0|0|0|0|false
C02|1|1|0|0|0|false
C03|1|1|1|0|0|false
C04|1|1|0|0|0|false
C05|0|0|0|1|1|false
C06|0|0|0|2|1|false
C07|0|0|0|1|2|false
C08|0|0|0|1|1|false
C09|0|0|0|0|0|false
C10|0|0|0|0|0|true
C11|1|0|0|0|0|false
C12|0|0|1|0|0|false
C13|0|0|2|0|0|false
```

These are the model's produced values; the production accumulator produced the
byte-identical 13 rows through its own `recordAttempt` / `recordLoad` /
`recordRequestExposure` / `recordDiscovery` / `project()` path.

## Second tranche — coverage partition and frozen receipt (rows C14–C19)

Re-run after extending the harness (verification still enabled):

1. `dafny translate js --include-runtime ... mps04c3.correspondence-harness.dfy -o tools/formal-verification/.tmp-oracle-mps04c3/mps04oracle`
   → exit 0, `7 verified, 0 errors`
2. `bun .../mps04oracle.js` → exit 0, 19 rows
3. `bun tools/formal-verification/verification/mps04c3.correspondence.ts .../mps04oracle.js`
   → exit 0, `correspondence: compared=19 mismatches=0`,
   `negative controls: all rejected structurally`, `CORRESPONDENCE OK`

Additional oracle rows:

```
C14|unavailable|0
C15|complete|0
C16|disabled|0
C17|partial|1
C18|1|1|1|1
C19|0|0|0|0
```

Row families (each with its own exact grammar, all registered before execution):

| Kind | Fields | Production seam captured |
| --- | --- | --- |
| `counts` (C01–C13) | case, attempts, selected, distinctLoadedVersions, distinctExposedVersions, uniqueRequests, discoveryObserved | `project().totals` + `discoveryObserved` |
| `coverage` (C14–C17) | case, coverage, omissions(overflow) | `effectiveCoverage()` + `project().overflow` |
| `frozen` (C18–C19) | case, attempts, loadedVersions, exposedVersions, requests | `project().totals` after `freeze()` and a LATE event stream |

- C14 fresh scope ⇒ `unavailable`, 0 omissions (never a fabricated zero).
- C15 `declareCompleteWindow()` ⇒ `complete`.
- C16 `markDisabled()` after a declared window ⇒ `disabled` (disabling dominates).
- C17 ONE oversized request identity ⇒ `downgrade()` ⇒ `partial` with omission
  count 1 — the model's omission counter and the production `overflow` agree on
  BOTH the state and the loss count.
- C18 the scope is RETIRED (`freeze()` / `Retired`) and then a LATE stream is
  offered: both sides return the SAME frozen receipt `1|1|1|1` — the late
  attempt/exposure/load move nothing.
- C19 retired with nothing observed, then a late stream: `0|0|0|0` — a late
  event cannot manufacture facts for a retired scope.

## What each case witnesses

- C01 empty window: zero counts, `discoveryObserved=false` (unobserved ≠
  fabricated zero).
- C02 selected attempt only; C03 attempt + load; C04 duplicate attempt identity
  is idempotent.
- C05 one request exposing one version; C06 one request exposing two versions
  (request counted once); C07 two requests exposing the same version (true
  union, requests=2); C08 duplicate request identity is idempotent.
- C09 a FOREIGN-scope event is an identity.
- C10 discovery metadata is NOT exposure and NOT a load.
- C11 a denied (user-only) attempt is an attempt but never a load.
- C12 a load alone is never an exposure.
- C13 three loads over two distinct versions ⇒ `distinctLoadedVersions=2`.

## Normalization / abstraction boundary

Model `Version(id, source, digest)` are naturals; production identities are
strings. The mapping is the decimal rendering of the same three numbers in both
directions (`Version(11,1,111)` ↔ `{id:"11",source:"1",digest:"111"}`), so the
correspondence is over identical identities. Model `Selected` ↔ production
outcome `"selected"`; other model outcomes map to production NON-selected
outcomes (the model only distinguishes selected/not-selected).

## Negative controls (all rejected structurally, no fabricated verifier run)

| Control | Rejected because |
| --- | --- |
| NC1 corrupted oracle value (`C06` field altered) | production row mismatch |
| NC2 missing registered case (`C07` removed) | `missing case key` |
| NC3 extra unbound key (`C99`) | `unbound case key` |
| NC4 duplicate key (repeated row) | `duplicate case key` |
| NC5 malformed row (2 fields) | `malformed row` |
| NC6 nonzero oracle exit (status 3, clean rows) | `oracleGate` requires exit 0 AND a full valid roster |
| NC7 stale/empty subject output | `missing case key` (empty output cannot pass) |

## Honest limits (residual)

This correspondence covers the ACCOUNTING PROJECTION (scope isolation,
occurrence dedupe, distinct-version counts, request union, discovery) only. It
does NOT yet cover, executably:
- the coverage/omission partition (`CoverageOf`, saturation ⇒ `partial`),
- the immutable terminal cut / retirement (`freeze()` / `Retired`),
- the abstract incumbent-authority and report-attach contract
  (`TerminalAuthority`, `AttachReport`),
- the E10/E12 paired production differential (observer healthy/off/throwing vs
  incumbent ledger transitions, publication identity/cardinality),
- a real host receiving/copy capture (ChatRow / CompletionOutputRow).

The production `SkillExposureAccumulator.freeze()` and
`effectiveCoverage()` / `markDisabled()` seams exist and are the intended
extensions for the coverage/retirement/cut cases.
