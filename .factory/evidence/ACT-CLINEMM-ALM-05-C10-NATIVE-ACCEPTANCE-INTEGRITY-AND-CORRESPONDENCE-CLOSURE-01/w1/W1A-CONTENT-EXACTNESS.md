# W1a — ALM-05 receipt CONTENT validation exactness (C9-P0-01)

ACT: `ACT-CLINEMM-ALM-05-C10-NATIVE-ACCEPTANCE-INTEGRITY-AND-CORRESPONDENCE-CLOSURE-01`
Scope: `tools/formal-verification/status/alm05.composed.content.ts` (qualification
code only; PRODUCTION_DELTA=NONE, MODEL_DELTA=NONE, CORPUS_DELTA=NONE).

## 1. RED (reproduced on the admitted baseline)

Committed in W0 (`w0/repro-c9-defects.ts`, run `~/.bun/bin/bun …/w0/repro-c9-defects.ts`).
`validateAlm05ReceiptContent()` accepted all four holes with `reasons: []`:

| Hole | Baseline result |
| --- | --- |
| (i) comparator with only **2** of the 36 cells | `accepted: true, reasons: []` |
| (ii) **foreign singleton** `R:Q99` | `accepted: true, reasons: []` |
| (iii) **duplicated** `D:Q01_host_pre_dispatch_refusal` | `accepted: true, reasons: []` |
| (iv) M14 log with only an **unrelated** postcondition (`LemmaSomethingElse`) | `accepted: true, reasons: [], mutantsDerived 14` |

Root causes observed in the pre-repair source (commit `3577d2587`, blob
`b775977389cae8334123310f68e201ad599d3bd9`):
`deriveCorrespondence` only checked `entry.equal === true` for whatever
comparisons existed (no membership/population/relation check);
`deriveMutants` accepted any error line containing the substring `postcondition`
with no identity, exit, declaration or obligation binding; `deriveOracle`
counted rows only; `deriveAdverse` did not bind the control identity.

## 2. Causal repair (single change, `alm05.composed.content.ts`)

Repaired file SHA-256 `cd37e80470cf7b22f4c7b1e74d3d74e39d5449677e9d25999108e1e450fe881e`
(byte copy retained at `w1/content.c10.repaired.ts`, identical digest).

1. **Correspondence** — exact membership and population from the FROZEN manifest
   (`buildAlm05ExpectedIndex()` / `buildAlm05RelationCoverage()` /
   `ALM05_CELL_RELATIONS`): every required cell exactly once; foreign, duplicate
   and absent cells refused; the asserted `relation` must equal the manifest's
   relation kind; a manifest-declared `capture_insufficient` cell never passes;
   `accepted === true`; `reasons` must be an empty array (no unexplained
   reason); `sourceDigest` must be a 64-hex digest; `cellCount`,
   `comparableCount` and `mismatchCount` must agree with the frozen denominator
   (36 cells, `comparableRelations` = 29).
2. **Mutants** — per-mutant log must carry the `# ALM-05 … original mutant <ID>
   (<Obligation>)` identity header matching the id AND its intended obligation;
   an actual `# exit=<n>` with `n != 0`; a Dafny summary with `errors > 0`; an
   actual `Error: … postcondition … could not be proved` diagnostic; refusal of
   syntax/type/resolution/unresolved errors; and an INDEPENDENT line→declaration
   mapping — the failed `Related location` `ensures` clause must be one of the
   `ensures` clauses of the lemma the obligation names, read from the ACTUAL
   model source (`readModelSource`, never the expected roster). M14 therefore
   requires the `PresentationClassConserved` lemma's postcondition.
3. **Oracle** — each of the 13 subkeys exactly once, each row with the exact
   canonical column population (`ALM05_D_COLUMNS`) and every field equal to
   `ALM05_D_EXPECTED_FIELDS`; wrong width or wrong value refused; foreign and
   duplicate rows refused.
4. **Verify/audit** — the EXACT required `model|oracle|restore` `.verify.log` /
   `.audit.log` population must be present, no foreign verify/audit artifact is
   accepted, findings must be 0 and errors must be 0.
5. **Adverse controls** — `REFUSED cause=intended` PLUS a bound control identity
   (`(<id>, …)`), so a renamed/swapped log is refused.

`readModelSource` is a new REQUIRED input on `Alm05ContentValidationInput`; an
absent/unreadable model source refuses (`ALM05_CONTENT_MODEL_SOURCE_ABSENT`).

## 3. GREEN (executed)

Command: `~/.bun/bin/bun test tools/formal-verification/status/alm05.composed.content.test.ts`

| State | Result |
| --- | --- |
| after repair | **27 pass / 0 fail**, 33 expect() calls, 1 file |

New W1a controls added (`describe("ALM-05 C10 W1a …")`): the four C9-P0-01 holes
individually, a relation-kind mismatch, the capture-insufficient cell `E:Q05`,
and an unexplained comparator reason. The pre-existing 20 content controls are
conserved and were updated only where the strict contract changed the required
fixture shape (strict mutant logs, full 36-cell comparator, strict receipt
obligations).

## 4. Independent necessity (one-change ablation)

The repaired validator was replaced by the pre-repair committed blob and the
same suite re-run; the repaired bytes were then restored and verified:

```
# ablated (pre-repair validator)
19 pass / 8 fail   (27 tests, 1 file)

# restored
sha256 tools/formal-verification/status/alm05.composed.content.ts =
cd37e80470cf7b22f4c7b1e74d3d74e39d5449677e9d25999108e1e450fe881e
27 pass / 0 fail   (27 tests, 1 file)
```

The 8 ablation failures are the newly-added strict controls plus the strict
positive: the repair is independently necessary for every one of them.

## 5. Positive control and honest limitation

The strict positive is a SYNTHETIC contract-shaped artifact set (never native
evidence). It now yields **exactly** the 7 reasons the frozen manifest itself
declares — `ALM05_CONTENT_CORRESPONDENCE_CAPTURE_INSUFFICIENT` for
`E:Q05, R:Q06b, R:Q06c, R:Q09, R:Q12, R:Q14, R:Q15` — and NO other refusal.
A fully accepted 36/36 content validation is therefore **not reachable at W1a**
and must not be: those seven cells are the exact W2 witnesses still missing
(`c10-e-q05`, `c10-r-q06b-c`, `c10-r-q09`, `c10-r-q12`, `c10-r-q14`,
`c10-r-q15`). Until W2 re-declares those relations with real discriminating
witnesses, an accepted receipt is refused by design — this is the fail-closed
behaviour the ACT requires ("No receipt accepted when any required cell is
capture-insufficient").

No production, model, oracle, corpus or Elm byte was changed; no test discovery
gate, lint/typecheck gate or pin was altered.
