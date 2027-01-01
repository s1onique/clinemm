# ACT-CLINEMM-ALM-05-C12 — W1a ACCEPTANCE FIXTURE REPAIR (RED -> GREEN)

**PRODUCTION_DELTA = NONE.** No production file was modified: the strict content
validator, the receipt parser, the collector, the manifest and the model are
byte-identical to the admitted ENTRY. Only three SYNTHETIC test fixtures were
repaired. No synthetic positive was published into the real accepted index.

## 1. RED (measured at ENTRY, cwd = repository root, bun 1.4.4)

Baseline focused suites (`w0/CUSTODY.md` W0.7), reproduced before any edit:

| Suite | Result |
| --- | --- |
| `status/alm05.composed.content.test.ts` | 26 pass / **1 fail**, 29 expect |
| `status/alm05.composed.content.test.ts` + `status/alm05.composed.receipt.test.ts` | 64 pass / **2 fail**, 110 expect |

After repairing those two, the wider roster exposed a **third** incumbent RED
that C11 had not run: `status/alm05.composed.collector.test.ts` —
`collects complete phase facts into a receipt the strict parser accepts`
failed with 9 `ALM05_CONTENT_REFUSED:*` reasons.

## 2. The genuinely identified root causes (three, all fixture defects)

### 2.1 Stale hardcoded capture-insufficient count (content + receipt fixtures)

Both fixtures asserted the positive receipt is refused by **7**
capture-insufficient cells and named them
`(E:Q05, R:Q06b, R:Q06c, R:Q09, R:Q12, R:Q14, R:Q15)`. Measured from the frozen
manifest: `Object.entries(ALM05_CELL_RELATIONS)` = **36** cells —
`semantic_equality: 32`, `structural_applicability: 1` (R:Q14),
`capture_insufficient: 3` = **R:Q06c, R:Q12, R:Q15**; the emitted code list was
3, the expectation was 7. The hardcoded expectation predates C11's successful
re-establishment of E:Q05, R:Q06b, R:Q09 and R:Q14, whose repairs remain in
place. Nothing about the production refusal changed.

### 2.2 The collector fixture's readers returned `null` (C11's documented cause)

`evidenceFor().readText` and `provenanceFor().readBlobText` were `() => null`,
so the strict parser saw `ALM05_CONTENT_ARTIFACT_UNREADABLE` for the six verify
and audit logs and for `oracle.stdout.log`, and
`ALM05_CONTENT_MODEL_SOURCE_ABSENT`. The fixture also recorded
`sha256: fakeSha(...)` digests that described **no bytes at all** — a digest
that cannot be validated against content.

### 2.3 The collector positive asserted full acceptance, which the contract forbids

`expect(parsed.acceptanceReasons).toEqual([])` and
`expect(parsed.acceptanceValid).toBe(true)` are unsatisfiable while the frozen
manifest declares any `capture_insufficient` cell: that validator branch refuses
unconditionally. Requiring `accepted=true` there would have been a genuine
weakening (a structural downgrade of an insufficient cell).

## 3. Bounded fix (fixtures only, production untouched)

1. `status/alm05.composed.content.test.ts` — the expected capture-insufficient
   SET is now **derived from the frozen manifest**, and the emitted reason set
   must equal it exactly (`detail` carries the cell id). Strictly stronger than a
   hardcoded count.
2. `status/alm05.composed.receipt.test.ts` — same manifest-derived exact-set
   assertion on `acceptanceReasons`.
3. `status/alm05.composed.collector.test.ts` — a **byte-consistent** fixture:
   `artifactContent()` produces the real content for every declared artifact name
   (verify/audit logs with the 33/0 and 1/0 summaries, the 13 oracle D rows, all
   14 mutant logs with the independently mapped `ensures` clause read from the
   ACTUAL frozen model source, all 16 adverse-control logs, the 36-cell
   comparator) and the recorded `sha256` values are computed **from those
   bytes**; `readText` serves those bytes and returns `null` for any undeclared
   name (no plausible default); `readBlobText` serves the ACTUAL model source for
   the model path only and `null` otherwise; the source-closure digest for the
   model path is `sha(MODEL_SOURCE)`. The acceptance assertion is the same
   manifest-derived exact set, with `acceptanceValid === (expected === 0)` — an
   insufficient cell stays a **rejection**, never a downgrade.

`ALM05_MODEL_SOURCE_PATH` is module-private in `alm05.composed.receipt.ts`; the
fixture declares its own path constant rather than widening production surface.

## 4. GREEN (measured after the fix, same cwd, same bun)

| Suite | Result |
| --- | --- |
| `status/alm05.composed.content.test.ts` | **27 pass / 0 fail**, 34 expect |
| `status/alm05.composed.receipt.test.ts` | **39 pass / 0 fail**, 87 expect |
| `status/alm05.composed.collector.test.ts` | **16 pass / 0 fail**, 40 expect |
| **focused ALM-05 roster (9 files)** | **192 pass / 0 fail**, 951 expect |

Diff: 3 files changed, 185 insertions / 12 deletions — all three are
`tools/formal-verification/status/alm05.composed.*.test.ts` fixtures.

## 5. Negative controls conserved (all observed GREEN in those runs)

`C9-P0-01(i)` 2-of-36 comparator; `(ii)` foreign singleton `R:Q99`;
`(iii)` duplicated cell; `(iv)` UNRELATED postcondition is not the intended
obligation; a comparator asserting a different relation kind than the manifest;
a manifest-declared capture-insufficient cell (E:Q05) can never be accepted; a
comparator carrying an unexplained reason; a DIGEST-CORRECT but failing verify
log (errors != 0); a verify log without a Dafny summary; an audit log with
findings; an EMPTY artifact; an unreadable artifact; a MISSING oracle subkey
row; a FOREIGN oracle row; a duplicate oracle row; a survived mutant; a mutant
killed by a SYNTAX error; a mutant killed by an unrelated cause (wrong cause);
an adverse control that did not refuse; an adverse control refusing for the wrong
cause; a correspondence comparator reporting a mismatch; a count-only
correspondence claim; a receipt claiming oracle emission the content does not
support; a receipt claiming all mutants killed when a log shows survival; a
receipt omitting a required phase; an unreadable/absent model blob through
provenance (missing model source); `ALM05_CONTENT_MODEL_SOURCE_ABSENT`; the
collector fail-closed roster (missing/non-PASS/shortfall/missing-artifact/
foreign-artifact phase, unemitted oracle subkey, unkilled mutation, wrong
intended cause, unrestored mutation, non-refusing adverse control, missing
source-closure entry, unconfined out-dir, dirty worktree claim, owner-act
mismatch).

**A correct digest alone still cannot validate content**: the digest-correct
content-invalid controls are GREEN in the same suites. No production reader was
made optional, no default was invented, no error was suppressed, and no
CLI/registration/index override was introduced for the frozen relation contract.
