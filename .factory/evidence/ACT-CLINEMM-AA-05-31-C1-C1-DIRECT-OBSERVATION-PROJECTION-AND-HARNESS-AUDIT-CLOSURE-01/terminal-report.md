# ACT-CLINEMM-AA-05-31-C1-C1-DIRECT-OBSERVATION-PROJECTION-AND-HARNESS-AUDIT-CLOSURE-01

## Disposition

**D1 — AA05_31_C1_C1_DIRECT_OBSERVATION_AND_HARNESS_AUDIT_SOURCE_QUALIFIED**

The two remaining gaps recorded against the C1 witness are closed: every mandatory row
field is genuinely sourced at its represented measurement phase, and the separately
executed harness audit receipt now exists. No production, proof, oracle, comparator,
mutant or corpus delta.

## Identities

| Identity | Value |
| --- | --- |
| ENTRY HEAD / TREE | `22c50adfb7339c9ee7f47b2642a7aa272c5a878a` / `ae6e77944c094d8e4e6ad85472479ff41e02b7de` |
| QUALIFYING (source correction) HEAD / TREE | `ce4536537456febcedfa5cd36d52979ef9554b46` / `e1a2de846bf1adcafb7a582e3650b3620f497901` |
| Corrected witness sha256 | `b81de605b8847498cd5cfd397cb711bb63f16de5b597ae7af41b6f3762e9ec2e` |
| Witness sha256 at ENTRY | `8d3999efdb7b659c16d00b1a25ba966a381be78cc07ce490de1a0fa0941ee769` |

FINAL HEAD/TREE is the committed subject that carries this report and its manifest; it is
recorded in the ledger settlement, not predicted here.

## W0 — custody and frozen roster

- Repository `s1onique/clinemm`, branch `main`, ENTRY clean (0 paths), no active Git
  operation, protected stash `stash@{0}` preserved, 4 pre-existing detached worktrees
  preserved. No checkout/reset/fetch/push/merge/switch/stash mutation, no worktree
  cleanup.
- C1 (`765fc1c5`) is not an ancestor of ENTRY (IHA-01-B06 was integrated in between);
  the C1 evidence directory and the C1 witness test are byte-identical across the
  re-landing. C1's sealed 18-entry `SHA256SUMS` verifies **all 18 OK** on ENTRY bytes.
- Frozen digests recorded in `w0/custody-and-frozen-roster.md`: model
  `88ffb582…c42087d`, harness `ded554ab…73d16cfa`, imported parent
  `6f0bb227…a205ca37`, parent harness `ae550985…0ec8d1750`, comparator
  `08e44240…f97186016`, mutation driver `9b0c105c…b145f9653`, 96-key ledger
  `4cb237ff…ab6c66d` (FROZEN_DENOMINATOR=96, unchanged).
- Inherited mutant campaign confirmed: `MUTANTS_TOTAL=25 MUTANTS_KILLED=25
  MUTANTS_FAILED=0`, `BASE_RESTORED_GREEN=True`, `PARENT_UNCHANGED=True`, bound to the
  same model/parent digests. Reused, not rerun; no mutant authored.
- Roster frozen from the committed comparator: 29 mandatory keys, 8-field schema plus
  `ordinaryExit` on two keys = 234 field comparisons, 6 MODEL_ONLY keys.

## W1 — field-source correction (see `w1/field-source-correction-table.md`)

Twenty classes of expected-as-observed projection were found at entry. The correction is
confined to the C1 witness test and preserves every existing assertion, expected result,
fixed-check authorization, independent start/attempt measurement and the separate
terminal fixture outcome.

- Literal `acceptedDelta` (1 or 0) on ten P4/P5 rows → measured net change of offered
  observation cardinality read immediately before and after the represented event
  boundary (`produceRealObservation` returns `producerPhaseDelta`; read/construction rows
  baseline immediately before the whole action).
- Literal `outcome`/`reason`/`recorded` on the five P4 lifetime rows and
  `p5-readiness-not-admission` → the producer's own per-identity result.
- P6 repeat-read literal readiness/reason → the last real consumer read is retained.
- `recorded=false` on the five no-producer rows → supported by an observed absence of any
  record attempt at the trusted intake seam (TEST-ONLY call-through counter, delegating
  to the real intake unchanged).
- The `OMITTED_FROM_ROSTER` fallback was masking a genuine result absence (the producer
  iterates only the granted roster): the categorical outcome is now derived from that
  roster boundary plus the observed absence, and a missing result for a **granted**
  identity now throws. `requireIdentityResult` makes a missing mandatory result an
  explicit failure everywhere.
- Zero deltas also conserve the offered observation object identity and the record-attempt
  count, so a same-cardinality replacement cannot pass as conservation.

Fresh focused run: **29/29 tests pass**, 29 unique mandatory direct rows emitted into a
fresh output file (`AA0531C1_OUT`, no stale append rows). The corrected rows are
byte-identical to the historical C1 rows — the historical comparator arithmetic was
right; the provenance is now measured.

Discriminator (temporary test-only probe, reverted): changing the represented readiness
context made the run fail the expectation
(`AssertionError: expected 'KNOWN_AVAILABLE' to be 'UNKNOWN'`) and emitted **0** rows, so
the collector carries observed data rather than the known constant.

## W2 — fresh correspondence and harness audit

- **Fresh harness audit** (the missing receipt): `dafny audit
  aa0531c1.correspondence-harness.dfy` → `Dafny auditor completed with 0 findings`,
  exit 0, Dafny 4.11.0. Audit is not verification.
- Fresh verify: harness 1 verified / 0 errors; model 67 verified / 0 errors; model audit
  0 findings.
- Fresh compiled oracle `dafny run --target:py` → exit 0, **35** keyed model rows
  (29 mandatory + 6 MODEL_ONLY); oracle unchanged.
- Unchanged C1 strict typed comparator on the fresh pair: `baseline_green=True`,
  **matched_cases=29**, **matched_fields=234**, 6 MODEL_ONLY keys separately excluded, no
  missing/extra/duplicate/malformed/schema/type/mismatch residue,
  **value_controls=12/12** (all rejected at the intended field),
  **structural_controls=9/9**, `BASE_RESTORED_GREEN=True`, exit 0.

## W3 — gates on the committed subject

Subject `ce4536537456febcedfa5cd36d52979ef9554b46` / tree
`e1a2de846bf1adcafb7a582e3650b3620f497901`, working tree clean:

| Gate | Result | Log |
| --- | --- | --- |
| Focused corrected witness | 29/29 passed, 29 rows, exit 0 | `w1/c1c1-witness.log` |
| Focused lint (biome, apps/vscode) | `Checked 1 file in 52ms. No fixes applied.`, exit 0 | `w3/focused-lint.log` |
| repository-hygiene | PASS, 28008 tracked paths, 0 ephemeral root fixtures, exit 0 | `w3/repository-hygiene.log` |
| extension-typecheck (`tsc --noEmit`) | `TSC_EXIT=0` (Node v24.19.0) | `w3/extension-typecheck.log` |

Inherited unchanged producer/consumer regression receipts from C1 are conserved with the
frozen relevant bytes; no redundant campaign was run.

## Whole-diff scope

`git diff 22c50adfb7339c9ee7f47b2642a7aa272c5a878a ce4536537456febcedfa5cd36d52979ef9554b46`:
one path — the witness test (233 insertions, 71 deletions). This evidence directory is
additive. PRODUCTION_DELTA=NONE, FORMAL_MODEL_DELTA=NONE, ORACLE_HARNESS_DELTA=NONE,
COMPARATOR_DELTA=NONE, MUTATION_CAMPAIGN_DELTA=NONE, FROZEN_DENOMINATOR=96. No
predecessor evidence, ACT, report or receipt was modified.

## Residuals and standing boundaries (unchanged)

- The historical C1 D1 account is preserved verbatim with this successor correction
  attached; C1's report, evidence, receipts and ledger were not rewritten.
- AA0529_PUBLICATION=OPEN/PARKED; AA0530 independent.
- protected dependency-artifact read-root / external executable discovery BOUNDARY.
- MODEL_SELECTION=NOT_EXECUTED; LIVE=NOT_OBSERVED; LIVE_READINESS=UNKNOWN;
  ARTIFACT=UNBOUND; NATIVE_ENFORCEMENT=NOT_EXECUTED; UX_IMPROVEMENT=UNMEASURED.
- No claim is made that 96 live commands were admitted or executed, and none that
  readiness grants ordinary execution. The ordinary terminal is an explicitly bounded
  fake fixture. A successful model comparison is not a live toolchain check.
- Operator owns dogfood and packaging. This correction is finished.
