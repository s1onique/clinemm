# W1d — fresh per-invocation observation producer and observation-derived verdicts (C9-P0-04)

ACT: `ACT-CLINEMM-ALM-05-C10-NATIVE-ACCEPTANCE-INTEGRITY-AND-CORRESPONDENCE-CLOSURE-01`
Status: **R-ARM PRODUCER IMPLEMENTED AND EXECUTED; E and T arms still have no
producer (their own W2 items).** Item NOT attested — see §6.

## 1. RED (W0, commit `3577d2587`)

`w0/ADMISSION.md` §5, `w0/repro-c9-defects.ts`: the real
`alm05.correspondence.witness.ts` only CHECKED for `observations.jsonl` and then
overwrote the comparator with `equal = !reasons.some(r => r.includes(cellId))` —
substring-inferred, expectation-derived, and able to report a positive cell under
a global failure. Observed there: `comparisonCount 36`, `mismatchCount 36`,
`equalTrueCount 0` after repair.

## 2. Producer implemented (new file)

`tools/formal-verification/verification/alm05.observation.producer.ts`
- `--invocation-root <dir> --run-id <id>`; **refuses (exit 2)** when
  `<root>/observations.jsonl` already exists — a prior invocation root can never
  be reused, and an inherited JSONL is never consumed.
- computes the frozen subject fingerprint (same canonical input roster digest the
  joined run binds to) and writes a **per-invocation preload** installing
  `bindAlm05ObservationContext({sourceDigest, runId, witnessId})` so the REAL
  witness modules emit the provenance they actually observed (an unbound emission
  still throws).
- spawns each real witness (`bun test --preload … <file>`) with
  **module-correct cwd** (`apps/vscode`) and `ALM05_OBSERVATIONS_OUT` bound to the
  new confined path, capturing raw `stdout`, `stderr` and the exit of every child
  into `observation-child.<witnessId>.{stdout.log,stderr.log,exit}`, plus
  `summary-observation-production.json` (`children[]`, `sourceDigest`,
  `observationsSha256`, `observationRowCount`, `complete`).
- `complete` requires EVERY child exit 0 AND a non-empty artifact; otherwise
  exit 1.

## 3. Executed evidence

| Probe | Command result |
| --- | --- |
| Nonzero-child control (`w1/probe-producer-root`) | 7 children exit 1 (preload could not resolve `bun` on the child PATH), `observationRowCount 0`, `complete:false`, producer exit 1 — a failed child can never yield accepted production |
| GREEN producer (`w1/probe-producer-root2`, after prepending the runtime bin dir to the child PATH) | 7 children exit 0, `observationRowCount 17`, `complete:true`, `observationsSha256 244c39a3…36dc` |
| Reused invocation root (`w1/probe-e2e`, second run) | exit 2, `refusing to reuse …/observations.jsonl` |
| Emitted rows | 17 REAL R-arm rows produced by the real witnesses: `R:Q01 Q02 Q03 Q03b Q04 Q05b Q05c Q06 Q06b Q06c Q07 Q10 Q11 Q12 Q14 Q15 Q16`, each carrying its own `provenance.witnessId` |
| End-to-end witness (`w1/probe-e2e`, run `w1d-e2e`) | `cellCount 36`, `comparableCount 29`, `comparisons` all `equal:false`, `mismatchCount 36`, reasons include `capture_insufficient_relation:E:Q05, R:Q14, R:Q06b, R:Q06c …` — NO positive cell is projected from an unobserved relation |

## 4. Verdict derivation and counts (no substring inference)

`tools/formal-verification/status/alm05.correspondence.joined-run.ts` emits one
OBSERVATION-DERIVED entry per required cell:
`cells[] = {arm, key, relation, observed, disposition}` with `disposition ∈
validated | unvalidated | mismatch | missing | capture_insufficient`, plus the
SEPARATE counts `requiredCellCount`, `declaredComparableCount`,
`observedCellCount`, `validatedSemanticCount`, `validatedStructuralCount`,
`captureInsufficientCount`, `missingCount`, `unvalidatedCount`,
`mismatchedCellCount`.

`verification/alm05.correspondence.witness.ts` sets
`equal = (disposition === "validated")` only, takes `relation` from the report,
and REFUSES (`cell_dispositions_absent`, exit 1) when the joined report carries
no per-cell dispositions.

## 5. Controls GREEN

```
~/.bun/bin/bun test \
  tools/formal-verification/status/alm05.correspondence.provenance.test.ts \
  tools/formal-verification/status/alm05.correspondence.validator.test.ts \
  tools/formal-verification/status/alm05.source.closure.test.ts \
  tools/formal-verification/status/alm05.observation.producer.test.ts
  -> 92 pass / 0 fail, 526 expect() calls, 4 files
```

New suite `alm05.observation.producer.test.ts` (5 pass) drives the REAL producer
and the REAL witness as child processes:
reused invocation root → exit 2; missing arguments → exit 2; witness with NO
observation artifact → exit 1 `missing input`; witness with observations but no
oracle artifact → exit 1; observation artifact from a DIFFERENT run (stale run
binding) → exit 1.
Stale source digest, foreign/missing/duplicate row and altered fields are
covered by the incumbent provenance/validator controls (unchanged, still GREEN).

## 6. Honest gap (why this item is not attested)

- The producer roster contains the seven REAL **R-arm** witnesses only. The **E**
  arm (`E:Q05`, Elm-vocabulary + real runtime projection) and the **T**
  conservation arm have NO producer at all yet: they are the `c10-e-q05` and
  `c10-replay-conservation` W2 items, and neither arm emits observations today.
  Consequently 17 of 36 cells are observed and E/T remain `capture_insufficient`
  by the frozen manifest.
- The `unsupported cell` and `global rejection` controls are exercised by the
  incumbent provenance/validator suites and the W0 probe rather than by the new
  producer suite.
- No production, model, oracle, corpus or Elm byte was changed.
