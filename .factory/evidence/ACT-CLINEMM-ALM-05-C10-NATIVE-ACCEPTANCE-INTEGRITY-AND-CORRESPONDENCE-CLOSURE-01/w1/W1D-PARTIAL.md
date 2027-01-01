# W1d — observation-derived per-cell verdicts (PARTIAL; producer NOT implemented)

ACT: `ACT-CLINEMM-ALM-05-C10-NATIVE-ACCEPTANCE-INTEGRITY-AND-CORRESPONDENCE-CLOSURE-01`
**Status: PARTIAL. The item is NOT attested; the fresh producer runner is still
missing.** This record covers only the part that was actually executed.

## 1. RED (recorded in W0, commit `3577d2587`)

`w0/ADMISSION.md` §5 + `w0/repro-c9-defects.ts`: the real
`alm05.correspondence.witness.ts` spawns `joined-run.ts` and then REWRITES
`correspondence-comparator.json` with `equal = !reasons.some(r => r.includes(cellId))`
— expectation-derived, substring-based, with no `relation`, no counts, and
unobserved cells conflated with mismatch (`mismatchCount: 36`).

## 2. Repair made here (narrow, qualification code only)

**`status/alm05.correspondence.joined-run.ts`** now emits OBSERVATION-DERIVED
per-cell dispositions and honest counts in its report:
`cells[] = { arm, key, relation, observed, disposition }` where `disposition` ∈
`validated | unvalidated | mismatch | missing | capture_insufficient`, derived
from the ACTUAL joined rows and the exact verdict reasons (never a substring).
New fields: `validatedSemanticCount`, `validatedStructuralCount`,
`captureInsufficientCount`, `missingCount`, `cells`.

**`verification/alm05.correspondence.witness.ts`** no longer infers equality:
- it requires the joined report to carry `cells` (absent ⇒ refuse with
  `cell_dispositions_absent`, comparator emptied, exit 1);
- `equal` is `disposition === "validated"`; `relation` comes from the report;
- the comparator is written with `accepted`, `sourceDigest`, `cellCount`,
  `comparableCount`, `mismatchCount`, `reasons`, `comparisons` (the shape the
  repaired content validator requires);
- `mismatchCount` is the count of NON-validated cells, not the reason count.

## 3. GREEN (executed)

```
~/.bun/bin/bun test \
  tools/formal-verification/status/alm05.correspondence.provenance.test.ts \
  tools/formal-verification/status/alm05.correspondence.validator.test.ts \
  tools/formal-verification/status/alm05.source.closure.test.ts
  -> 87 pass / 0 fail, 516 expect() calls, 3 files
```

W0 probe re-run after the repair (real witness spawning the real joined run):
`comparisonCount: 36`, `equalTrueCount: 0`, `comparatorAccepted: false` — no cell
is projected positive under a global failure.

## 4. NOT done (exact missing premise)

1. **No fresh per-invocation producer.** There is still no runner that executes
   the real E/R witness commands and the T conservation producer with
   module-correct cwd under `ALM05_OBSERVATIONS_OUT`, capturing raw child
   exits/stdout/stderr and the verified input/subject fingerprints into a fresh
   confined `observations.jsonl` per invocation. The witness still consumes a
   pre-existing file and only checks its presence.
2. The observer controls listed in the ACT are therefore NOT implemented:
   missing producer output, nonzero child, stale run/source, foreign/missing/
   duplicate row, altered fields, global rejection, unsupported cell, reused
   invocation root.
3. The six W2 witness cells remain `capture_insufficient`, so the strict
   content validator still refuses an accepted receipt by design.

No production, model, oracle, corpus or Elm byte was changed.
