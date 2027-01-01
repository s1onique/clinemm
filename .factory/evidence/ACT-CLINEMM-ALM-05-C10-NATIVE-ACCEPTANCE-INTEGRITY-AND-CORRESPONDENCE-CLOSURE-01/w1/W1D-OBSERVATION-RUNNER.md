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

## 6. T arm added (conservation producer)

The roster now also runs the REAL T conservation producer
(`tools/formal-verification/status/alm05.correspondence.conservation.ts`) as a
DIRECT script child. That producer was bound to the emitter so its row carries
the producer provenance instead of an unattributed row:

- `observations.jsonl` → **18 rows** (`w1/probe-producer-root4`, run
  `w1d-producer-probe4`, `complete:true`, `observationsSha256 c84b426e…99d`)
- the T row: `{"arm":"T","key":"Q17","facts":{"alm03Tests":"83","alm04Tests":"30","corpusUnchanged":"true"},"provenance":{"sourceDigest":"88de5f75…2846","runId":"w1d-producer-probe4","witnessId":"alm05.t-conservation","occurrence":"T:Q17"}}`
  — the counts come from the ACTUAL ALM-03/ALM-04 vitest rosters and the frozen
  corpus digest, and the provenance comes from the runner's binding.

**Silent no-op caught and fixed:** `bun --preload <p> run <script>` is NOT a
valid form — it exited 0 while only listing package scripts, so the first T
attempt appended nothing and the run still reported 17 rows. The script child is
now executed directly (`bun <file>`), and the producer's `observationRowCount`
plus the per-row `arm:key` inspection are what exposed the missing row — an exit
0 alone was NOT accepted as production.

## 7. E arm — no child command by design (inspected, not assumed)

`tools/formal-verification/verification/alm05.correspondence.collectors.ts`
lines 276-312 (`collectAlm05ECorrespondence`) builds the single `E:Q05` row
**in-process** from the real `elmSource` + `tsPolicySource` read by the joined
run: it extracts the Elm tags, extracts the TS tags, set-compares them, emits
`facts { vocabularyEqual, elmTagCount }` and reasons
`vocabulary_missing_in_ts:<tag>` / `vocabulary_missing_in_elm:<tag>`.
So the E arm is NOT an emitted observation and there is no E witness command to
add to the producer roster. The roster therefore covers every arm that is
child-produced: **R** (7 real witnesses, 17 rows) + **T** (1 conservation row).

`E:Q05` remains `capture_insufficient` under the frozen manifest because the W2a
obligation additionally requires the real closed runtime projection comparison
and an explicit relation kind — that is the separate `c10-e-q05` item, not W1d.

## 8. Limitations recorded honestly

- The `unsupported cell` and `global rejection` controls are exercised by the
  incumbent provenance/validator suites and the W0 probe rather than by the new
  producer suite.
- `bun --preload <p> run <script>` silently exited 0 while listing package
  scripts; the T row was missing and only the row-count/`arm:key` inspection
  exposed it. The script child now runs directly (`bun <file>`).
- No production, model, oracle, corpus or Elm byte was changed.

