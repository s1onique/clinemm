# ACE-02-C5 W1 — comparator totality, normal-path admission and process exit

## W1a — exact frozen-seam RED (unchanged C4 comparator, unchanged C4 inputs)

Script: `w1/repro/run-c4-red.sh` (executed with `bash`). The comparator under test is the
unchanged C4 file, sha256 `1355344fe52a3309cee74488d876efdec7e27eab076c18b2c878f7509a7b6280`
(printed by the script itself). No C4 byte was modified.

| # | Input | Observed exit | Observed summary | Reproduced defect |
| --- | --- | --- | --- | --- |
| 1 | empty oracle + real C4 manifest/runtime | **0** | `admissionErrors 0, matched 0, mismatched 0` — `normalPass=true` | **Q1 false accept** (zero comparisons, success exit) |
| 2 | original C4 20-pair oracle | **0** | `matched 12, mismatched 2` of 14 compared | **Q2** mismatch does not fail the process |
| 3 | isolated extra oracle pair `N06_foreign_binding.undeclaredExtraField` | **0** | accepted, `matched 1` | undeclared oracle pair admitted |
| 4 | original oracle with `P01_faithful_typed` pair removed | **0** | `matched 11, mismatched 2` | missing declared oracle pair admitted |

Receipts: `w1/repro/c4-empty-oracle.{exit.txt,stdout.txt,stderr.txt,verdict.json}`,
`c4-original-20.*`, `c4-extra-oracle.*`, `c4-missing-pair.*`, `empty-oracle.jsonl`,
`one-extra-oracle.jsonl`, `oracle-missing-p01.jsonl`.

### Declared vs observed set inventory (derived from the actual C4 files)

- C4 manifest: 14 core rows + 9 receiving rows = **23 keys**, **107 declared fields**.
- C4 runtime: 14 core keys + 10 receiving keys = **24 keys** (including the omitted
  `N06_foreign_binding`), **113 observed fields**.
- C4 oracle: **20** emitted `(key, field)` pairs.
- Intersection actually compared by the C4 comparator: **14** pairs (12 matched, 2 mismatched).
- **93** declared fields have no oracle counterpart and were silently skipped.
- **6** oracle pairs are undeclared: `N06_foreign_binding.dispatchesForeign`,
  `P04_batch_ordered.batchAuthorized`, `Q2_faithful_positive.decisionHardFloor`,
  `Q2_lossy_withheld.decisionWrongDigest`, `Q3_same_invocation.dispatchesDuplicate`,
  `Q3_same_invocation.dispatchesSame`.
- The C4 comparator consumed no receipts at all (no subject/HEAD/manifest/child binding).

## W1b — the total C5 checker: `ace02c5.strict-comparator.ts`

1. **Strict JSON** — real recursive-descent tokenizer per object/array/line; rejects malformed
   values, trailing content, non-finite numbers and **duplicate decoded object properties**
   (including `\u`-escaped spellings). All sets are `Map`/`Set` (no `Record` key tricks, no
   regex-only scan claiming strict JSON).
2. **Declared contract (M)** — `{ rows: [{ key, family, arm?, fields: { name: typeSpec } }] }` with
   `declaredEntryCount`, `declaredKeyCount` and `mode`; counts must equal the actual declared set,
   |M| > 0, duplicate rows/entries rejected, `mode` must equal the checker mode.
3. **Runtime projection (R)** — JSONL `{ key, family, arm?, fields: { name: value } }`, strict
   parse, duplicate rows/entries rejected, family/arm must agree with the declaration.
4. **Oracle projection (O)** — JSONL `{ key, field, value }`, strict parse, duplicate
   `(key, field)` rows rejected even when identical, missing `value` rejected.
5. **Total set equality** — M = R = O with explicit missing-in-runtime / missing-in-oracle /
   undeclared-runtime / undeclared-oracle admission errors. No intersection relaxation: a declared
   field with no oracle counterpart is an admission error, never a skip.
6. **Typed exact comparison** — declared type grammar `string | bool | int | null | T[]`
   (recursive, so nested ordered vectors are typed). `int` requires an exact integer token
   (`2.0` and `true` rejected); arrays compare as ordered vectors; explicit `null` is a distinct
   value, never absence and never `false`/`0`.

### Receipt binding and process exit

7. **Receipts** — in qualifying mode receipts are mandatory: `mode`, manifest sha256, checker
   sha256, subject `HEAD`/`TREE` equal to `git rev-parse`, exactly one child per role
   (`runtime-core`, `runtime-receiving`, `oracle`), no unexpected role, per-child qualification,
   `exit === 0`, `signal === null`, `error === null`, no timeout, distinct `invocationId`s and
   `runId`s, the documented transport decode of the child's **raw stdout** must equal its rows
   file byte-for-byte, the measured emission count must equal the rows count, rows/stdout/stderr
   digests must match the files, every declared source must match the worktree bytes **and** the
   committed Git blob at `HEAD`, and the admitted `--runtime`/`--oracle` paths must be exactly
   those children's rows files. In qualifying mode any child whose executable/argv mentions
   `selfqual` is rejected.
8. **Process exit** — `0` iff zero admission errors (totality, schema, type, receipts), zero value
   mismatches and a non-empty declared contract; every other outcome exits `1`. The verdict
   reports expected/admitted/matched/mismatched counts, per-family expected/matched/mismatch/
   typeError totals and every mismatch cause.

## W1c — machinery qualification (selfqualification only)

`ace02c5.selfqual.child.ts`, `ace02c5.selfqual.runner.ts`; fixture manifest
`w1/selfqual/selfqual.manifest.json` (2 keys, 6 declared entries, family `SQ`, types `string`,
`bool`, `int`, `string[]`, `string[][]`). Every receipt is marked
`qualification: "selfqualification"`; nothing here is qualifying evidence.

Executed result (`w1/selfqual/selfqual-controls.json`):

- `controlCount = 25`, **`allExpectationsMet = true`**
- `green.exit = 0` — complete typed fixture with three real child invocations admitted
- 24 negative controls all exit non-zero for their intended cause: empty oracle, missing oracle
  field, extra oracle field, identical duplicate oracle row, oracle row missing value,
  bool-as-int, float-as-int, ordered-vector permutation, nested array shape, explicit `null` for
  a declared string, duplicate decoded property (literal and `\u`-escaped), runtime missing
  field, runtime extra row, runtime duplicate row, runtime wrong type, receipt missing child,
  receipt non-zero exit, receipt duplicate invocationId, receipt stale manifest sha, receipt
  stale rows sha, receipt rows not the documented stdout decode, selfqual receipts presented in
  **qualifying** mode, and the original **C4 real panel rejected as incomplete**
- One-site totality ablation: replacing only the `missingInOracle` admission push with a no-op
  and rerunning the empty-oracle negative gives **exit 0 / normalPass true** (C4 Q1 false accept
  reproduced); restoring the ablated copy byte-identically (`restoreByteIdentical = true`) gives
  **exit 1**

Raw child outputs, rows, digests, receipts: `w1/selfqual/*.stdout.txt`, `*.stderr.txt`,
`*.rows.jsonl`, `selfqual.receipts.json`, `ctrl/*.verdict.json`, `ablation/*`.

## Derived copies not committed (reproducible, gate-respecting)

The repository pre-commit secret scanner (gitleaks `generic-api-key`) flags machine JSON rows whose
`"key": "<panel-key>"` pairs carry high-entropy hyphenated values, so the following **derived
copies** are not committed. Each is byte-reproducible from committed inputs:

| Derived copy | Reproduce with |
| --- | --- |
| `w1/repro/oracle-missing-p01.jsonl` | `w1/repro/run-c4-red.sh` (committed) over the committed C4 oracle |
| `w1/repro/c4-original-20-verdict.json`, `w1/repro/c4-missing-pair-verdict.json` | same script |
| `w1/selfqual/ctrl/red-c4-real-panel-incomplete.{oracle,core,recv}.jsonl`, `.manifest.json`, `.verdict.json` | committed `ace02c5.selfqual.runner.ts` |

The load-bearing facts of those runs ARE committed: the real process exit codes
(`c4-*.exit.txt`), the comparator stdout summaries (`c4-*.stdout.txt`), and the full 25-control
roster with per-control exit, `normalPass` and first admission error
(`w1/selfqual/selfqual-controls.json`). No gate or scanner allowlist was modified.

## Honest limits

- W1c is machinery qualification only; it establishes no correspondence for the real ACE-02 panel.
- The checker binds observed provenance (subject, manifest, checker, child, digests, source
  blobs); it makes no cryptographic-authenticity claim beyond those bindings.
- The real 18-family panel, the V1/V2 premise refinement, fresh Dafny verify/audit, semantic
  mutants and exact-subject correspondence are W2/W3 work and are **not** claimed here.

