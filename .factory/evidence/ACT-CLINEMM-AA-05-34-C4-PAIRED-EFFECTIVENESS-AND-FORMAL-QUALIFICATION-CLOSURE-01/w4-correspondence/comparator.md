# AA-05-34-C4 — W4 STRICT TYPED CORRESPONDENCE: PARTIAL (ORACLE + COMPARATOR ONLY)

ACT: ACT-CLINEMM-AA-05-34-C4-PAIRED-EFFECTIVENESS-AND-FORMAL-QUALIFICATION-CLOSURE-01

Comparator: `tools/formal-verification/verification/aa0534c4.strict-comparator.ts`
Run: `bun tools/formal-verification/verification/aa0534c4.strict-comparator.ts`
Latest run: command job `cmd_my6de4vkwhobnj8i`.

The comparator SPAWNS the compiled oracle itself
(`dafny run --target:py tools/formal-verification/verification/aa0534c4.correspondence-harness.dfy`)
— no hand-written expected JSON, no oracle row copied from a runtime value.

## Achieved (oracle side + comparator structure)

- Oracle rows: **47**, declared keys: **47**, baseline faults: **[]**,
  verdict **TOTALITY_OK**. The 47-key declared roster is the 32 base D/N/E keys
  plus the enumerated subkeys (N05a–e, N07a/b, N09a/b, N10a/b, N11a/b/c, E03b,
  E04a/b, E05a/b/c, E06a/b) and the separately labelled controlled baseline row
  E01_BASELINE.
- Strict parser: rejects malformed rows, empty keys, malformed properties,
  duplicate keys, duplicate fields, absent values, undeclared fields, unexpected
  keys, missing keys, boolean-vs-integer coercion, count-vs-boolean coercion.
- Negative controls: **10 declared, 9 rejected for their intended cause**:
  | Control | Intended cause | Rejected | Fault |
  | --- | --- | --- | --- |
  | C01_readiness_flip | KNOWN_AVAILABLE→UNKNOWN drift on a ready row | **NO** | (none) |
  | C02_duplicate_row | identical duplicate row | YES | DUPLICATE_KEY:E01 |
  | C03_conflicting_duplicate | conflicting duplicate row | YES | DUPLICATE_KEY:E02 |
  | C04_missing_row | omitted required key | YES | MISSING_KEY:E08 |
  | C05_bool_as_int | boolean vs integer coercion | YES | WRONG_TYPE_BOOL:D01:catalogued:1 |
  | C06_absent_value | absent value vs false/0 | YES | ABSENT_VALUE:E01:readiness |
  | C07_count_as_bool | count carrying a boolean | YES | WRONG_TYPE_COUNT:N15:refused_attempts:false |
  | C08_undeclared_field | undeclared field | YES | UNDECLARED_FIELD:D06:invented |
  | C09_malformed_property | malformed property | YES | MALFORMED_PROPERTY:E09 |
  | C10_unexpected_key | undeclared key | YES | UNEXPECTED_KEY:Z99 |

Two ACT-owned comparator corrections were made during this arm and are recorded:

1. `FIELD_KINDS` did not declare `repeated_readiness`, which the oracle emits on
   N16. The first run therefore reported `TOTALITY_FAILED` with
   `UNDECLARED_FIELD:N16:repeated_readiness`, and EVERY control looked
   "rejected" purely because of that pre-existing baseline fault. Declared the
   field and re-ran; the baseline then became TOTALITY_OK.
2. Consequence of (1): the honest control result is 9/10, not 10/10. The earlier
   "10/10 rejected" reading was an artifact of the contaminated baseline and is
   discarded.

## DIRECT FINDING — reason-token vocabulary diverges (statuses and counters correspond)

Fresh oracle run `dafny run --target:py tools/formal-verification/verification/aa0534c4.correspondence-harness.dfy`
(command job `cmd_my6dj74df33a65u1`) emitted all 47 rows, 4 verified / 0 errors —
re-confirming exact totality. Comparing those oracle rows DIRECTLY against the
ACTUAL production reason tokens read from the C3 witness
(`aa0534c3.effective-context-projection.witness.test.ts`):

| Key | Oracle (model) | Runtime (production) | Corresponds? |
| --- | --- | --- | --- |
| readiness token (all E cases) | KNOWN_AVAILABLE / KNOWN_UNAVAILABLE / UNKNOWN | KNOWN_AVAILABLE / KNOWN_UNAVAILABLE / UNKNOWN | **YES** |
| attempts / starts counters | 0 / 0 | measured 0 probe starts | **YES** |
| E01 / E07 / E09 reason | `NONE` | `TRUSTED_OBSERVATION_OBSERVED_AVAILABLE` / `..._UNAVAILABLE` | NO (provenance vs absence) |
| E02 reason | `EFFECTIVE_BINDING_MISMATCH` | `WRONG_EFFECTIVE_CONTEXT` | NO (naming) |
| E06a reason | `OBSERVATION_NOT_ACCEPTED` | `NO_TRUSTED_OBSERVATION` | NO (naming) |
| E03b / E08 / N12 reason | `EFFECTIVE_CONTEXT_UNESTABLISHED` | `EFFECTIVE_CONTEXT_UNESTABLISHED` | **YES** |

Interpretation: the readiness STATUS alphabet and the counters correspond
exactly; the REASON token alphabet is a genuine model↔production correspondence
gap (the abstract model chose different reason tokens, and treats a positive's
reason as `NONE` while production reports observation provenance). This is NOT a
production defect — production is self-consistent — it is a formal-model
naming/rendering gap. Closing it requires a narrow successor reason-rendering
map plus a fresh verify, a separate audit and re-execution of the 11 semantic
mutants, i.e. a separate bounded formal iteration that was NOT performed here.

## NOT ACHIEVED — the decisive gap

- **No independently captured runtime row set.** The ACTUAL producer / provider /

  consumer / approval / dispatch seams are instrumented only for the readiness
  projection pump (F01–F03 in the W1 harness). There is no second, independently
  observed D/N/E row set, so there is nothing to compare the oracle against:
  `runtime_comparison = NOT_COLLECTED`.
- **C01 survives.** `KNOWN_AVAILABLE → UNKNOWN` on a READY row is structurally
  well-formed, so the comparator accepts it. Rejecting value drift requires an
  INDEPENDENT observation of the same field; with no runtime row set there is no
  such source. A comparator that only validates structure cannot certify
  correspondence, and this one does not claim to.
- **Required control classes not constructed**, because they are value/semantic
  controls that need the runtime side: omitted/foreign effective context on a
  ready row; stale ready after a genuine revocation; attempts/count falsification
  against an observed count; missing measured output.
- Envelope/receipt binding (subject digest, run/invocation identity, foreign or
  stale receipt rejection) is NOT implemented — the comparator reads one
  un-bound oracle text stream.
- The oracle `NatToken` presentation token saturates at `2+`, so `catalog_size`
  and `roster_size` carry no cardinality; a strict comparator would have to
  avoid treating `2+` as a measurement.

## Verdict

`STRICT_CORRESPONDENCE = NOT_ESTABLISHED`. The oracle half ran and is total over
the declared 47-key roster; the comparison half has no independent runtime
counterpart and 1 of 10 controls survives. Exact totality against observed
runtime rows, zero required mismatch/missing/incomparable, and all controls
rejected for intended cause are NOT demonstrated, so this item's Done-when
condition is UNMET. No runtime row was fabricated and no oracle row was edited.
