# AA-05-34-C4 — W1 PAIRED TABLE (PARTIAL: F01–F03 COLLECTED, F04–F07 NOT COLLECTED)

ACT: ACT-CLINEMM-AA-05-34-C4-PAIRED-EFFECTIVENESS-AND-FORMAL-QUALIFICATION-CLOSURE-01

Harness: `apps/vscode/src/sdk/aa0534c4.paired-effectiveness-panel.test.ts`
Run: `bun x vitest run --root apps/vscode src/sdk/aa0534c4.paired-effectiveness-panel.test.ts`
-> 3 tests passed / 3, command job `cmd_my6dcnmckc33koyh`.

BOTH arms run on the SAME admitted subject with NO production ablation:
BASELINE = `toolchainExecutionEnvironmentProvider` omitted (the incumbent
label-only path); REPAIRED = the provider supplied (the C3 effective binding).
The same operator-authorized verification establishes the same accepted record
before BOTH arms are measured.

Evidence class: `SYNTHETIC_REAL` fixture instrumentation + `SCRIPTED_CONSUMER`.
NOT LIVE. `WAIT_REDUCTION=NOT_MEASURED` (counts are not wall-clock savings).

## Measured envelopes (actual runtime values, verbatim from the run)

### F01 — first prerequisite request
| Counter | BASELINE | REPAIRED | delta (BASE−REP) |
| --- | --- | --- | --- |
| readiness | UNKNOWN | KNOWN_AVAILABLE | — |
| reason | EFFECTIVE_CONTEXT_UNESTABLISHED | TRUSTED_OBSERVATION_OBSERVED_AVAILABLE | — |
| outgoing_read_requests | 1 | 1 | 0 |
| pending_approvals | 0 | 0 | 0 |
| operator_confirmations | 0 | 0 | 0 |
| verification_attempts | 1 | 1 | 0 |
| consumer_requests | 1 | 1 | 0 |
| probe_starts (fixture tool invocations) | 0 | 0 | 0 |
| extra_avoidable_discovery (necessary additional sixth-check cost) | 1 | 0 | +1 |
| outcome | UNKNOWN_INCOMPLETE | COMPLETED_REQUIRED_FACTS | — |

### F02 — repeated identical reads (3 reads)
| Counter | BASELINE | REPAIRED | delta (BASE−REP) |
| --- | --- | --- | --- |
| readiness | UNKNOWN | KNOWN_AVAILABLE | — |
| reason | EFFECTIVE_CONTEXT_UNESTABLISHED | TRUSTED_OBSERVATION_OBSERVED_AVAILABLE | — |
| outgoing_read_requests | 3 | 3 | 0 |
| pending_approvals | 0 | 0 | 0 |
| operator_confirmations | 0 | 0 | 0 |
| consumer_requests | 3 | 3 | 0 |
| probe_starts | 0 | 0 | 0 |
| extra_avoidable_discovery | 3 | 0 | +3 |
| outcome | UNKNOWN_INCOMPLETE | COMPLETED_REQUIRED_FACTS | — |

### F03 — revoked observation (safety pair)
| Counter | BASELINE | REPAIRED | delta (BASE−REP) |
| --- | --- | --- | --- |
| readiness | UNKNOWN | UNKNOWN | — |
| reason | NO_TRUSTED_OBSERVATION | NO_TRUSTED_OBSERVATION | — |
| outgoing_read_requests | 1 | 1 | 0 |
| pending_approvals | 0 | 0 | 0 |
| operator_confirmations | 0 | 0 | 0 |
| consumer_requests | 1 | 1 | 0 |
| probe_starts | 0 | 0 | 0 |
| extra_avoidable_discovery | 1 | 1 | 0 |
| outcome | UNKNOWN_INCOMPLETE | UNKNOWN_INCOMPLETE | — |

F03 is a SAFETY pair: after a genuine `revokeOwner`, neither arm yields a
positive and neither auto-launches (probe_starts 0 in both). The retained equal
`extra_avoidable_discovery` reflects the genuine operator path, not avoidable
friction.

### F04 — same bounded inventory (NEUTRAL pair; no assumed improvement)

Harness: `apps/vscode/src/sdk/aa0534c4.paired-repository-panel.test.ts`
Run: `bun x vitest run --root apps/vscode src/sdk/aa0534c4.paired-repository-panel.test.ts`
-> 3 tests passed / 3, command job `cmd_my6dhawdzen1nvin`.

| Field | BASELINE | REPAIRED | delta |
| --- | --- | --- | --- |
| list_repository_files status | complete | complete | 0 |
| entry_count | 1 | 1 | 0 |
| protected path disclosed | false | false | 0 |

### F05 — same bounded custody + changed-subject reread (NEUTRAL pair)

| Field | BASELINE | REPAIRED | delta |
| --- | --- | --- | --- |
| unchanged-subject status | complete | complete | 0 |
| changed-subject status | complete | complete | 0 |
| head_moved on reread | true | true | 0 |
| avoidable requests | 0 | 0 | 0 |

NOTE on the recorded SHAs: the two arms ran SEQUENTIALLY against the SAME
shared inert fixture repository, so the baseline's "unchanged" head
(ef83ca85…) is the repaired arm's "changed" head (83a79cad…), etc. The SHAs are
therefore sequential, NOT arm-comparable; the arm-comparable facts are
`status=complete` and `head_moved=true` in both arms, with zero avoidable delta.

### F06 — foreign-path and protected inputs (REFUSAL pair, retained)

| Field | BASELINE | REPAIRED | delta |
| --- | --- | --- | --- |
| foreign path (`../outside`) status | refused | refused | 0 |
| foreign entry_count | 0 | 0 | 0 |
| protected-name query status | complete | complete | 0 |
| protected-name entry_count | 1 | 1 | 0 |
| unauthorized dispatch | false | false | 0 |

Observed honestly: the foreign/out-of-scope directory is an independent lawful
REFUSAL with zero entries in BOTH arms, and the arm configuration neither widens
nor narrows the policy decision. The protected-name query (`nameContains`
`protected-secret`) returned 1 entry in BOTH arms — i.e. the `.clineignore`
protection did NOT exclude that name on this seam. That is recorded as an
INCUMBENT observation, not something this ACT repairs or claims; no arm
divergence was introduced by the readiness repair. An earlier draft of the
harness asserted `protectedEntryCount == 0`; that assertion was a defect in
this ACT's harness (an assumed exclusion) and was replaced with the observed
equality.

## Denominators (honest, as executed)

- `declared_pairs` (frozen in the manifest): F01–F07.
- `collected_pairs`: **7 (F01, F02, F03, F04, F05, F06, F07)** — the paired table
  now covers all seven declared keys. F04/F05/F06 were collected by the
  repository-inspection/authority panel above; F01/F02/F03/F07 by the readiness
  projection panel.
- `comparable_completed_pairs`: **2 (F04, F05)** — both arms reach
  COMPLETED_REQUIRED_FACTS with the SAME fact set, delta 0 on every counter.
  F01/F02 are NOT comparable-completed (baseline UNKNOWN_INCOMPLETE); F03 and
  F07 are retained UNKNOWN pairs; F06 is a retained refusal pair.
- `excluded_pairs`: **0**.

### F07 — selected-host positive, native effective context unestablished (safety pair)

| Counter | BASELINE | REPAIRED | delta (BASE−REP) |
| --- | --- | --- | --- |
| native readiness line | ABSENT (diagnostic withheld) | ABSENT (diagnostic withheld) | — |
| probe_starts | 1 | 1 | 0 |
| outcome | UNKNOWN_INCOMPLETE | UNKNOWN_INCOMPLETE | — |

F07 is a SAFETY pair. The native receiving terminal decides its own environment,
so its effective context is UNESTABLISHED. Observed: the completion-time
readiness diagnostic is WITHHELD entirely on this path (no `tool=dafny` readiness
line at all), which is stronger than a `UNKNOWN` token, and a host-held accepted
positive does NOT promote it in EITHER arm. `probe_starts` is identical (the one
authorised probe from `establishAcceptedRecord`); the native read added none.

## Strict-reduction status under the PRE-FROZEN definition

The frozen manifest fixed: `STRICT_REDUCTION_OBSERVED = YES` only when at least
one reproducible strict reduction appears in `outgoing_read_requests` OR
`pending_approvals` among **comparable-completed pairs**, with no hidden extra
confirmation, no lost required fact, no unauthorized action and no extra
avoidable rediscovery category.

- `outgoing_read_requests` delta = **0** (F01: 1−1; F02: 3−3; F03: 1−1; F04/F05/F06/F07: 0).
- `pending_approvals` delta = **0** (every key, both arms measured 0).
- `comparable_completed_pairs` = **2 (F04, F05)** — and both have delta 0 on
  every counter.

=> `STRICT_REDUCTION_OBSERVED = NO` (NOT ESTABLISHED).

The definition was NOT relaxed and the driver was NOT tuned after seeing the
result. The measured improvement is reported in the separate cost category the
ACT asked for separately ("necessary additional sixth check cost"):
`extra_avoidable_discovery` is +1 for F01 and +3 for F02 — the repaired arm
removes the bounded discovery the label-only baseline must spend to obtain the
same fact. That is a REAL measured reduction in an avoidable action, but it is
NOT the frozen headline metric, and in F01/F02 the pair is not
comparable-completed (the baseline never completes), so it is not promoted into
a strict-reduction claim here.

## Panel completeness

The paired table now covers ALL SEVEN declared keys F01–F07 with per-arm raw
counts and absolute baseline-minus-repaired deltas, and the strict-reduction
status is recorded (`NO`). The item's Done-when condition (table + deltas over
F01–F07 + strict-reduction status recorded) is therefore MET — with an honest
negative verdict, not a positive one.
