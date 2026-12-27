# W3 — first genuine mismatch recorded BEFORE correction (the RED)

ACT: AA-05-34-C5 W3 (`c5-correspondence`). This records the first actual,
unmodified correspondence gap between the independent runtime observations and
the inherited C4 compiled oracle, before any C5 rendering/successor adapter.

## Sources (both independent)

- **Runtime (independent)**: W1 captured envelope
  `w1-runtime/envelopes/DNE_RUNTIME/envelope-aa0534c5-w1-dne-run-2026-12-28t02.json`
  (47 keys; W1 capture job `cmd_my6ecuhv6g1e3ndz`, vitest 1/1 PASS). Values were
  observed from the real seams (catalog/grant, producer, provider,
  `createVscodeExtraTools`, `AgentRuntime` outgoing `run_commands`, native
  receiving path).
- **Oracle (inherited C4, byte-identical, NOT edited)**: fresh compiled run of
  `tools/formal-verification/verification/aa0534c4.correspondence-harness.dfy`
  via `dafny run --target:py`, job `cmd_my6eh570kqd0920i` (4 verified, 0 errors;
  47 `AA0534C4_W4|...` rows).

## Tally (field-level, common declared fields)

- 47/47 keys present in both sets (totality holds — row count is NOT agreement).
- 22 keys agree on every common field.
- **25 keys mismatch on the reason token and/or the NatToken cardinality.**

## Agreement classes (22 keys — status/outcome/counter/boolean correspond)

D01–D05 (catalogued/argv/shell/launch_allowed), N01–N02 (start-allowed false),
N03 (VERIFICATION_REFUSED/unknown_tool_identity), N04 (nonfixed/shell/arbitrary
false), N05a–e (VERIFICATION_INCONCLUSIVE/identity_evidence_missing), N09a
(VERIFICATION_REFUSED/context_changed), N12 (EFFECTIVE_CONTEXT_UNESTABLISHED),
N13 (false/false/false/false), N14 (0/0/0), N15 (0/0/true/true), N16
(KNOWN_AVAILABLE/probe_starts=0/bounded_reads=1), E03 (true/true/true/true),
E03b (EFFECTIVE_CONTEXT_UNESTABLISHED).

## First-mismatch classes (the RED, 25 keys)

### Q4 — reason vocabulary: C4 abstract reason ≠ production reason token

| Key | Oracle (C4) | Runtime (W1) |
| --- | --- | --- |
| N06 | outcome=VERIFICATION_FAILED, reason=NONE | reason=invocation_failed |
| N07a | outcome=VERIFICATION_INCONCLUSIVE, reason=ambiguous | reason=invocation_timed_out |
| N07b | outcome=OBSERVED_UNAVAILABLE, reason=NONE | reason=identity_absent |
| N08 | OBSERVATION_NOT_ACCEPTED | NO_TRUSTED_OBSERVATION |
| N09b | CONTEXT_MISMATCH | WRONG_ENVIRONMENT |
| N10a | OBSERVATION_NOT_PRESENTABLE | NO_TRUSTED_OBSERVATION |
| N10b | EFFECTIVE_BINDING_MISMATCH | WRONG_EFFECTIVE_CONTEXT |
| N11a,N11b,N11c | OBSERVATION_NOT_PRESENTABLE | NO_TRUSTED_OBSERVATION |
| E01 | KNOWN_AVAILABLE, reason=NONE | reason=TRUSTED_OBSERVATION_OBSERVED_AVAILABLE |
| E01_BASELINE | reason=EFFECTIVE_CONTEXT_UNESTABLISHED | reason=WRONG_EFFECTIVE_CONTEXT |
| E02 | EFFECTIVE_BINDING_MISMATCH | WRONG_EFFECTIVE_CONTEXT |
| E04a,E04b,E05a,E05b,E05c,E06b | OBSERVATION_NOT_PRESENTABLE | NO_TRUSTED_OBSERVATION |
| E06a | OBSERVATION_NOT_ACCEPTED | NO_TRUSTED_OBSERVATION |
| E07 | KNOWN_AVAILABLE, reason=NONE | reason=TRUSTED_OBSERVATION_OBSERVED_AVAILABLE |
| E09 | KNOWN_UNAVAILABLE, reason=NONE | reason=TRUSTED_OBSERVATION_OBSERVED_UNAVAILABLE |

### Q5 — NatToken saturation: `2+` ≠ exact cardinality 6

| Key | Oracle (C4) | Runtime (W1) |
| --- | --- | --- |
| D06 | catalog_size=2+ | catalog_size=6 |
| D07 | roster_size=2+ | roster_size=6 |

### Genuine conflation (needs a narrow successor, not mere renaming)

- **E01_BASELINE** exposes a real modeling conflation: the C4 generator
  `DLabelOnlyEffective()` renders `EFFECTIVE_CONTEXT_UNESTABLISHED`, but the
  actual faithful C2 label-only projection produced
  `WRONG_EFFECTIVE_CONTEXT` (an established-but-wrong context bounding an
  accepted observation), which the C4 model has no distinct discriminator for.
  Label-only ≠ providerabsent/unestablished.
- **Positive/negative provenance**: the model's `KNOWN_AVAILABLE`/`KNOWN_UNAVAILABLE`
  carry no reason, whereas production emits the trusted-observation provenance
  reason (`TRUSTED_OBSERVATION_OBSERVED_AVAILABLE`/`UNAVAILABLE`).
- **Provider-filtered vs consumer reasons**: `OBSERVATION_NOT_PRESENTABLE`/
  `OBSERVATION_NOT_ACCEPTED`/`EFFECTIVE_BINDING_MISMATCH`/`CONTEXT_MISMATCH`/
  `EFFECTIVE_CONTEXT_UNESTABLISHED` are provider-side abstract reasons, whereas
  the consumer surface maps to `NO_TRUSTED_OBSERVATION`/`WRONG_EFFECTIVE_CONTEXT`/
  `WRONG_ENVIRONMENT`.

### E08 — readiness representation

| Key | Oracle (C4) | Runtime (W1) |
| --- | --- | --- |
| E08 | readiness=UNKNOWN, reason=EFFECTIVE_CONTEXT_UNESTABLISHED | readiness=ABSENT, reason=ABSENT (typed absence — native path withholds diagnostic) |

Absence is not the same as a proven UNKNOWN; recorded, not coerced.

## Status

This is the genuine W3 **RED only**. The C5 narrow versioned rendering/successor
adapter, strict value comparator over the two independent sets, 47/47 GREEN
agreement and the ~30 sensitivity controls are NOT yet built in this pass. The
C4 baseline oracle and all C4 evidence remain byte-identical and unmodified.
