# Q4 — persisted independent executable correspondence evidence (closure)

Both row sets below were ACTUALLY PRODUCED and PERSISTED during this
continuation. The observed rows were written by the actual corrected production
test from the rows its independent observations produced; they were **not**
regenerated from the expected oracle and **not** inferred from the fact that the
comparison succeeded.

## Schema (unchanged, C2-C1 corrected)

```
<family>|<case-id>|status=<s>|reason=<r>|rows=<n>|head=<yes|no>|complete=<yes|no>|actual=<n>|reported=<n>
```

Fields: `status`, `reason`, `rows`, `head`, `complete`, `actual`
(independently observed runner invocations at the receiving runtime seam),
`reported` (the model-visible `invocationCount`, suppressed on authority loss).
`actual` and `reported` are measured independently and never inferred from each
other.

## 1 — Executed oracle (raw)

Command (executed): `dafny run --target:py
tools/formal-verification/verification/sdt06c2c1.correspondence-harness.dfy`
-> **exit 0**, emitter produced **28 rows**.

| Artifact | SHA-256 |
| --- | --- |
| `oracle.executed.rows.txt` (raw stdout incl. verifier line) | see `SHA256SUMS` |
| `oracle.executed.rows.only.txt` (28 raw `SDT06` rows) | `b5d1ddcd310e56ce1a39daafc46fc7a0f5be3e5b637f0fdc1f6242594f2ef623` |
| `oracle.executed.stderr.txt` | see `SHA256SUMS` |

The executed oracle is **byte-identical** to the frozen committed fixture
`apps/vscode/src/sdk/__tests__/fixtures/sdt06c2c1.oracle-rows.txt`
(sha256 `b5d1ddcd310e56ce1a39daafc46fc7a0f5be3e5b637f0fdc1f6242594f2ef623`,
diff empty). The frozen fixture was preserved unmodified.

## 2 — Independently observed production rows (raw)

Command (executed), with the minimal opt-in test-only capture enabled:

```
cd apps/vscode
SDT06C2C1_CONTINUATION_CAPTURE=<abs>/observed.production.receipt.json \
SDT06C2C1_CONTINUATION_CAPTURE_ROWS=<abs>/observed.production.rows.txt \
bunx vitest run src/sdk/sdt06c2c1.correspondence.test.ts --reporter=verbose
```

-> **exit 0**, **8 passed (8)**: the corrected correspondence gate plus the six
comparator controls plus the exact-roster control.

| Artifact | SHA-256 |
| --- | --- |
| `observed.production.rows.txt` (28 raw observed rows) | `b5d1ddcd310e56ce1a39daafc46fc7a0f5be3e5b637f0fdc1f6242594f2ef623` |
| `observed.production.receipt.json` | see `SHA256SUMS` |
| `correspondence.continuation.log` | see `SHA256SUMS` |

The observed rows are byte-identical to the executed oracle (diff empty). The
capture path is a **test-only** opt-in (`SDT06C2C1_CONTINUATION_CAPTURE*`); when
the variables are unset the default suite is unchanged and no file is written.
No production diagnostic instrumentation was added.

## 3 — Comparator result and denominators

From the persisted receipt (actual, this run):

- `comparatorOk`: **true**
- `comparatorProblems`: **[]**
- `oracleRowCount`: **28**, `observedRowCount`: **28**
- missing = **0**, duplicate = **0**, extra = **0**, mismatch = **0**, malformed = **0**
- family denominators: `SDT06C2C1_F1=6`, `SDT06C2C1_F2=4`, `SDT06C2C1_F3=3`,
  `SDT06C2C1_F4=3`, `SDT06C2C1_F5=5`, `SDT06C2C1_F6=3`, `SDT06C2C1_F7=4`
  (6+4+3+3+5+3+4 = 28)

Comparator controls re-run with the focused correspondence test and all pass:
changed actual with identical reported -> refused (`mismatch`); changed reported
-> refused (`mismatch`); missing -> refused (`missing`); extra -> refused
(`extra`); duplicate -> refused (`duplicate`); malformed -> refused
(`malformed`).
The comparator's own `compareCorrespondence` implementation is unchanged, so the
predecessor comparator control receipts remain valid on identical inputs.

## 4 — Case/family/field mapping and case lineage

The case set is preserved exactly: 28 cases, same 7 families, same ids, same
`status|reason|rows|head|complete|actual|reported` field mapping. No case was
dropped, added or re-derived, so there is no denominator shrink and no arbitrary
extra case. The Q2 correction is a **test/evidence-only** addition: it adds the
new temporal witness cases
(`Q2a` same-operation pin conservation, `Q2b` same-operation loss absorption)
OUTSIDE the 28-case oracle roster, so no oracle row meaning changed and no
oracle row had to be remapped.

Q4 temporal premise receipts linked (see `../q2/receipt.md`):
`f5-loss-latched-despite-recovery` remains the F5 case whose `actual=1`
/`reported=0` pair the corrected schema separates; the new Q2b witness adds the
in-operation equivalent (healthy observation at the actual publication boundary
with the same `actual=1, reported=0` suppression) without changing the roster.

## 5 — Input provenance (SHA-256)

| Input | SHA-256 |
| --- | --- |
| `tools/formal-verification/verification/sdt06c2c1.dispatch-and-storage.dfy` | `776e030a591bf8fedcfc79139646276e47039da340b22e00521c4b265f910037` |
| `tools/formal-verification/verification/sdt06c2c1.correspondence-harness.dfy` | `4509fa59a2932a43373b108e7955c7662e7156cf68468bfb46f21642ab294b8c` |
| `apps/vscode/src/sdk/__tests__/fixtures/sdt06c2c1.oracle-rows.txt` | `b5d1ddcd310e56ce1a39daafc46fc7a0f5be3e5b637f0fdc1f6242594f2ef623` |
| `apps/vscode/src/sdk/sdt06c2c1.correspondence.test.ts` | see `SHA256SUMS` (changed only by the opt-in capture block) |
| `apps/vscode/src/sdk/sdt06c2c1.continuation-temporal.witness.test.ts` | see `SHA256SUMS` (new in the SUBJECT commit) |

Model, harness and fixture hashes are unchanged from the predecessor
`w2/sha256-inputs.txt`; only the test file gained the opt-in capture block.
Toolchain: dafny 4.11.0, git 2.54.0, bun 1.4.4, Python 3.12.14 — see
`../toolchain-solver-lock.txt`.

PASS: actual executed oracle and independently produced rows saved and hashed,
exact comparison PASS, corrected temporal obligations linked, exact input
provenance recorded.
