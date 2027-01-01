# ACT-CLINEMM-ALM-05-C12 — W1c INDEPENDENT CONTENT ACCEPTANCE

## 1. Independent recomputation of the expected contract

Measured from the frozen manifest via the incumbent comparator
(`tools/formal-verification/status/alm05.correspondence.validator.ts`):

| Fact | Measured |
| --- | --- |
| `buildAlm05ExpectedIndex().length` | **36** |
| cells by arm | `{"D":13,"R":21,"E":1,"T":1}` |
| `ALM05_CORRESPONDENCE_KEYS.length` | **22** |
| D subkeys (`ALM05_D_EXPECTED_FIELDS`) | **13** |
| `cellsByKind` | `semantic_equality: 32`, `structural_applicability: 1`, `capture_insufficient: 3` |
| `comparableRelations` | **33** |
| `captureInsufficient` | `["R:Q06c","R:Q12","R:Q15"]` |
| `undeclared` | `[]` |

The expected index is **derived from the frozen manifest**, never from a
producer verdict, a count, a filename or a claimed exit status. The comparator is
independent of the witness assertions: the expected per-cell facts and the typed
relation come from the manifest, and the content validator independently maps
each mutant obligation to its `ensures` clause by reading the ACTUAL frozen model
source.

## 2. Independent rejection roster — all GREEN

`tools/formal-verification/status/alm05.correspondence.validator.test.ts` +
`…/alm05.correspondence.provenance.test.ts` → **47 pass / 0 fail**, 153 expect.
(The 9-file focused ALM-05 roster containing them: **192 pass / 0 fail**, 951
expect.)

Counterexamples required by the ACT, each rejected for its own cause:

| Required counterexample | Observed control |
| --- | --- |
| fake equal labels | `FABRICATED acceptance: a row metadata verdict marker is refused`; `INCORRECT field: one comparable fact is wrong`; content `a count-only correspondence claim (no comparison list) is refused`; `C9-P0-01(i)` 2-of-36 |
| unrelated postcondition kill | `C9-P0-01(iv): an UNRELATED postcondition is not the intended obligation` |
| wrong-cause / syntax kills | `a mutant killed by a SYNTAX error is NOT a semantic kill`; `a mutant killed by an unrelated cause is refused (wrong cause)` |
| missing / extra / duplicate D rows | `MISSING row`; `DUPLICATE row`; `FOREIGN key row: a key outside the frozen roster`; `D collector is fail-closed: non-zero exit, missing and duplicate subkeys` |
| invented equivalence | `INVENTED equivalence: Q09 claiming a text-equality classifier` |
| forged carrier | `FORGED marker: POLICY_REFUSED class without the policy_refused presentation`; `FALSE refusal class: a non-refusal class carrying the policy_refused presentation`; `UNAUTHORIZED fallback: Q10 reporting that the refused fallback executed` |
| unbound evidence | `STALE digest: a row bound to another source identity`; `a malformed artifact line is a rejection reason, never silently dropped`; `an empty observation artifact is refused`; `bound emissions carry the observed provenance and re-enter the ingestion -> validator path` |
| swapped rows | `SWAPPED rows: Q01 carries Q02's expected facts and vice versa` |
| unsound no-start claim | `UNSOUND no-start claim: a D row claims not_executed while dispatch is unknown` |
| foreign arm | `FOREIGN arm row: an arm that is NOT applicable for the key` |
| Elm-side closure | `E collector is fail-closed: a renamed Elm tag breaks the equality both ways`; `… an EXTRA Elm tag is refused as missing in TS`; `… a DELETED Elm tag is refused as missing in Elm` |
| denominator shrink | `manifest freezes all 22 Q keys and the 13 D subkeys (no denominator shrink)` |

Adjacent positive: `POSITIVE (SYNTHETIC contract-shaped fixture): the manifest's
own expectations validate`, plus `D collector consumes the ACTUAL committed C7
oracle stdout (13 rows, exit 0)`, `E collector compares the ACTUAL Elm authority
with the ACTUAL production TS projection`, and `joint positive: ACTUAL D + ACTUAL
E rows join the SYNTHETIC R/T facts and validate`.

## 3. Strictness preserved

- Known capture insufficiency remains a **rejection**, never an accepted
  structural downgrade: the dedicated control `a manifest-declared
  capture-insufficient cell (E:Q05) can never be accepted` is GREEN, and the
  W1a fixture now asserts the manifest-derived insufficient set exactly with
  `acceptanceValid === (expected === 0)`.
- The strict accepted-index publication path and the existing registration were
  NOT bypassed, weakened or overridden; no new framework was introduced.
- `PRODUCTION_DELTA = NONE` in this step.

## 4. Honest limit

The comparator and its independent rejection roster are established, but the
**joined D/E/R/V/T correspondence run** that would consume a fresh complete
input set is still outstanding because it depends on `c12-formal` and
`c12-mutants`, which are blocked on the pinned native toolchain. No
`validatedSemanticCount` is claimed beyond what the rosters above measured.
